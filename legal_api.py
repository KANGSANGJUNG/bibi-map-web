"""입지조건·비선호시설(카카오 Local REST) · 사업자등록 상태(국세청) 조회 헬퍼.

[2026.12.27.5] 2단계 소스 정리 — app.py에서 분리(동작·응답·캐시 키·전역 상태 동일).
  · _kakao_place_search · _walk_min · _legal_place_texts · _legal_place_info (좌표 30일 캐시)
  · _biz_no_checksum_ok · biz_status_payload — 국세청 사업자 상태조회(odcloud nts-businessman/status)
라우트(/api/legal_place · /api/biz_status)는 app.py에 그대로 두고,
카카오 REST 키(KAKAO_REST_API_KEY)와 SQLite 캐시(_cache_read/_cache_write)는
호출 시점에 _app()으로 참조해 순환 import를 피한다.
"""
import math
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import requests


def _app():
    """app.py 모듈(호출 시점 참조) — 순환 import 방지."""
    m = sys.modules.get("app")
    if m is not None:
        return m
    import app as m
    return m


# [2026.12.27.2] 확인·설명서 ⑤ 입지조건 · ⑦ 비선호시설(1km) 자동 조회 — 카카오 Local REST.
#   · 카카오 REST 키는 Cloudtype 환경변수에만 있고 HTML/JS에 노출하지 않는다.
#   · 같은 좌표는 30일 캐시해 확인·설명서를 다시 열 때마다 외부 API를 호출하지 않는다.
def _kakao_place_search(query=None, category=None, lat=None, lng=None, radius=1000, size=5, sort="distance"):
    """카카오 Local 키워드/카테고리 반경 검색 → 이름·거리·주소만 정리해 반환."""
    if not _app().KAKAO_REST_API_KEY:
        return []
    try:
        lat_f = float(lat); lng_f = float(lng)
    except Exception:
        return []
    params = {"x": lng_f, "y": lat_f, "radius": max(1, int(radius)), "sort": sort, "size": max(1, min(int(size), 15))}
    if category:
        url = "https://dapi.kakao.com/v2/local/search/category.json"
        params["category_group_code"] = str(category)
    else:
        url = "https://dapi.kakao.com/v2/local/search/keyword.json"
        params["query"] = str(query or "")
    try:
        r = requests.get(url, params=params, headers={"Authorization": f"KakaoAK {_app().KAKAO_REST_API_KEY}"}, timeout=4.5)
        if r.status_code != 200:
            return []
        docs = (r.json() or {}).get("documents") or []
    except Exception:
        return []
    out = []
    for d in docs:
        if not isinstance(d, dict):
            continue
        try:
            dist = int(float(d.get("distance") or 0))
        except Exception:
            dist = 0
        if dist <= 0 or dist > radius:
            continue
        name = str(d.get("place_name") or "").strip()
        if not name:
            continue
        out.append({
            "name": name,
            "distance_m": dist,
            "category": str(d.get("category_name") or "").strip(),
            "address": str(d.get("road_address_name") or d.get("address_name") or "").strip(),
            "lat": d.get("y"), "lng": d.get("x"),
        })
    out.sort(key=lambda x: (x.get("distance_m") or 99999, x.get("name") or ""))
    return out


def _walk_min(dist_m):
    try:
        d = float(dist_m or 0)
    except Exception:
        d = 0.0
    if d <= 0:
        return 0
    return max(1, int(math.ceil(d / 67.0)))


def _legal_place_texts(items):
    """입지조건·비선호시설 검색 결과를 확인·설명서 입력 문자열로 정리한다."""
    items = items or {}

    def first(k):
        arr = items.get(k) or []
        return arr[0] if arr else None

    subway = first("subway"); bus = first("bus")
    transit_parts = []
    if subway:
        transit_parts.append(f"지하철 {subway['name']}(도보 {_walk_min(subway['distance_m'])}분)")
    if bus:
        transit_parts.append(f"버스 {bus['name']}(도보 {_walk_min(bus['distance_m'])}분)")
    transit = " · ".join(transit_parts) if transit_parts else "대중교통(지하철·버스) 반경 내 확인 없음"

    school_parts = []
    for k, label in (("elem", "초"), ("mid", "중"), ("high", "고")):
        x = first(k)
        if x:
            school_parts.append(f"{label} {x['name']}(도보 {_walk_min(x['distance_m'])}분)")
    school = " · ".join(school_parts) if school_parts else "교육시설 반경 내 확인 없음"

    amenity_parts = []
    mart = first("mart"); hospital = first("hospital")
    if mart:
        amenity_parts.append(f"대형마트 {mart['name']}(도보 {_walk_min(mart['distance_m'])}분)")
    if hospital:
        amenity_parts.append(f"종합병원 {hospital['name']}(도보 {_walk_min(hospital['distance_m'])}분)")
    amenity = " · ".join(amenity_parts) if amenity_parts else "대형마트·종합병원 반경 내 확인 없음"

    nonpref = items.get("nonpreferred") or []
    if nonpref:
        nonpref_text = ", ".join(f"{x['name']}({int(x['distance_m'])}m)" for x in nonpref[:3])
    else:
        nonpref_text = "반경 1km 내 확인된 주요 시설 없음 (현장 확인 필요)"
    return {"transit": transit, "school": school, "amenity": amenity, "nonpreferred": nonpref_text}


def _legal_place_info(lat, lng):
    """확인·설명서 ⑤ 입지조건·⑦ 비선호시설 자동 조회(카카오 로컬, 30일 캐시)."""
    try:
        lat_f = float(lat); lng_f = float(lng)
    except Exception:
        return {"ok": False, "available": False, "error": "좌표가 필요합니다.", "texts": {}}
    if not (-90 < lat_f < 90 and -180 < lng_f < 180):
        return {"ok": False, "available": False, "error": "좌표가 올바르지 않습니다.", "texts": {}}
    if not _app().KAKAO_REST_API_KEY:
        return {
            "ok": False, "available": False, "source": "Kakao Local",
            "error": "카카오 REST API 키가 설정되지 않아 입지조건을 자동 조회하지 못했습니다.",
            "texts": {},
        }
    ck = f"legal_place:v1:{round(lat_f, 5)}:{round(lng_f, 5)}"
    hit = _app()._cache_read(ck, 30 * 86400)
    if hit is not None:
        return hit
    tasks = {
        "subway": {"category": "SW8", "radius": 2500, "size": 5},
        "bus": {"query": "버스정류장", "radius": 700, "size": 5},
        "elem": {"query": "초등학교", "radius": 2000, "size": 5},
        "mid": {"query": "중학교", "radius": 2500, "size": 5},
        "high": {"query": "고등학교", "radius": 3000, "size": 5},
        "mart": {"category": "MT1", "radius": 2000, "size": 5},
        "hospital": {"query": "종합병원", "radius": 3000, "size": 5},
    }
    nonpref_specs = {
        "장례식장": ("장례식장", "장례"),
        "화장장": ("화장장", "화장"),
        "봉안당": ("봉안당", "봉안"),
        "묘지": ("묘지", "묘"),
        "쓰레기처리장": ("쓰레기처리장", "쓰레기"),
        "소각장": ("소각장", "소각"),
        "변전소": ("변전소", "변전"),
        "분뇨처리장": ("분뇨처리장", "분뇨"),
        "하수종말처리장": ("하수종말처리장", "하수"),
    }

    def _run(k, spec):
        try:
            return k, _kakao_place_search(
                query=spec.get("query"), category=spec.get("category"),
                lat=lat_f, lng=lng_f, radius=spec.get("radius", 1000), size=spec.get("size", 5),
            )
        except Exception:
            return k, []

    raw = {}
    try:
        with ThreadPoolExecutor(max_workers=6) as ex:
            futs = [ex.submit(_run, k, spec) for k, spec in tasks.items()]
            futs += [ex.submit(_run, "np:" + k, {"query": q, "radius": 1000, "size": 4}) for k, (q, _) in nonpref_specs.items()]
            for f in futs:
                k, arr = f.result()
                raw[k] = arr
    except Exception:
        for k, spec in tasks.items():
            kk, arr = _run(k, spec)
            raw[kk] = arr
    # 검색 결과 후처리 — 키워드 검색이 학원·동창회·ATM처럼 이름만 겹치는 항목을섞어 내려오는 경우를 거른다.
    def _keep(k, arr):
        out = []
        for x in (arr or []):
            nm = str(x.get("name") or "")
            cat = str(x.get("category") or "")
            if any(bad in nm for bad in ("학원", "교습소", "동창회", "재단", "주차장", "정류장", "부동산", "공인중개", "ATM", "은행", "편의점", "약국", "강당", "체육관", "운동장", "별관", "후문", "정문", "교문")):
                continue
            if k == "elem" and not ("초등학교" in nm or "초교" in nm or "초등학교" in cat):
                continue
            if k == "mid" and not ("중학교" in nm or "중학교" in cat):
                continue
            if k == "high" and not ("고등학교" in nm or "고등학교" in cat):
                continue
            if k == "hospital" and not ("종합병원" in nm or "종합병원" in cat or "의료원" in nm):
                continue
            if k == "mart" and not ("마트" in nm or "대형마트" in cat):
                continue
            out.append(x)
        return out
    items = {k: _keep(k, raw.get(k)) for k in tasks}
    # 비선호시설 — 반경 1km 검색 결과 중 시설명/분류가 실제로 맞는 것만, 같은 시설 중복 제거 후 거리순 최대 3개.
    np_seen, np_all = [], []
    for k, (q, must) in nonpref_specs.items():
        for x in (raw.get("np:" + k) or []):
            nm = str(x.get("name") or "")
            cat = str(x.get("category") or "")
            if must not in nm and must not in cat:
                continue
            if any(bad in nm for bad in ("부동산", "중개", "공인중개", "ATM", "은행", "편의점", "약국")):
                continue
            try:
                la = float(x.get("lat") or 0); lo = float(x.get("lng") or 0)
            except Exception:
                la, lo = 0.0, 0.0
            dup = False
            for y0 in np_all:
                ynm = re.sub(r"\s+", "", str(y0.get("name") or ""))
                if re.sub(r"\s+", "", nm) == ynm:
                    dup = True; break
                try:
                    if la and lo and float(y0.get("lat") or 0) and float(y0.get("lng") or 0):
                        if math.hypot(la - float(y0["lat"]), lo - float(y0["lng"])) < 0.0003:
                            dup = True; break
                except Exception:
                    pass
            if dup:
                continue
            y = dict(x)
            y["kind"] = q
            np_all.append(y)
    np_all.sort(key=lambda x: (x.get("distance_m") or 99999, x.get("name") or ""))
    items["nonpreferred"] = np_all[:3]
    texts = _legal_place_texts(items)
    out = {
        "ok": True, "available": True, "source": "Kakao Local",
        "lat": lat_f, "lng": lng_f, "items": items, "texts": texts,
        "basisTime": time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600)),
    }
    _app()._cache_write(ck, out)
    return out


def _biz_no_checksum_ok(bno):
    """국세청 사업자등록번호 체크섬(10자리) — 가중치 [1,3,7,1,3,7,1,3,5] + 9번째 자리×5 보정."""
    digits = re.sub(r"\D", "", str(bno or ""))
    if len(digits) != 10:
        return False
    w = (1, 3, 7, 1, 3, 7, 1, 3, 5)
    s = sum(int(digits[i]) * w[i] for i in range(9))
    s += (int(digits[8]) * 5) // 10
    check = (10 - (s % 10)) % 10
    return check == int(digits[9])


def biz_status_payload(bno_raw):
    """[2026.12.27.1] 사업자등록번호 국세청 상태조회(선택) — DATA_GO_KR_KEY로 odcloud nts-businessman/status 호출.

    키 미신청·미승인·쿼터초과(403/404 등)여도 UI가 깨지지 않게 ok=False + 형식 검증 결과만 돌려준다.
    """
    bno = re.sub(r"\D", "", str(bno_raw or ""))
    if len(bno) != 10:
        return {"ok": False, "bno": bno, "format_ok": False,
                "error": "사업자등록번호는 10자리 숫자여야 합니다."}, 400
    fmt_ok = _biz_no_checksum_ok(bno)
    out = {
        "ok": False, "bno": bno, "format_ok": fmt_ok,
        "status": "", "status_text": "", "tax_type": "", "fallback": True,
        "note": "형식 검증만 완료 (국세청 API 미연동)",
    }
    if not fmt_ok:
        out["note"] = "번호 확인 필요 (체크섬 불일치)"
        return out, 200
    key = os.environ.get("DATA_GO_KR_KEY") or os.environ.get("PUBLIC_DATA_KEY") or ""
    if not key:
        return out, 200
    try:
        r = requests.post(
            "https://api.odcloud.kr/api/nts-businessman/v1/status",
            params={"serviceKey": key, "returnType": "JSON"},
            json={"b_no": [bno]},
            headers={"Accept": "application/json", "Content-Type": "application/json"},
            timeout=4.0,
        )
        if r.status_code != 200:
            out["api_status"] = r.status_code
            return out, 200
        j = r.json() if r.text.strip().startswith("{") else {}
        rows = ((j.get("data") or []) if isinstance(j, dict) else [])
        row = rows[0] if rows and isinstance(rows[0], dict) else None
        if not row:
            out["api_status"] = 200
            return out, 200
        bst = str(row.get("b_stt") or "").strip()
        out["status"] = bst
        out["status_text"] = bst or ("등록되지 않음" if row.get("b_stt_cd") == "" else "")
        out["tax_type"] = str(row.get("tax_type") or "").strip()
        out["end_dt"] = str(row.get("end_dt") or "").strip()
        out["ok"] = True
        out["fallback"] = False
        out["note"] = "국세청 사업자 상태 조회 완료"
    except Exception as e:
        out["api_status"] = "error"
        out["api_error"] = str(e)[:80]
    return out, 200
