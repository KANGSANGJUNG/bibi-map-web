"""국토교통부 건축HUB 건축물대장·건축 인허가 공공데이터 연동 헬퍼.

[2026.12.27.5] 2단계 소스 정리 — app.py에서 분리(동작·응답·캐시 키·전역 상태 동일).
  · 건축HUB 건축인허가 이력(archhub MCP): _parse_permit_history_text · _permit_history_cached
  · 건축물대장 전유부(전유공용면적) 호실 명세: _exclusive_parts_info · _expos_build_rooms
  · 특정 동 전유부 지연 조회: _exclusive_dong_info · _expos_fetch_page
  · 표제부·층별개요 동별 현황: _dong_data · _bldhub_get · _bldhub_get_retry · _flr_rank
라우트(/api/exclusive_dong)와 SQLite 캐시(_cache_read/_cache_write)·상수(PY_SQM)는
app.py에 그대로 두고, 호출 시점에 _app()으로 참조해 순환 import를 피한다.
"""
import json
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


# ---------------------------------------------------------------------------
# 건축 인허가 이력(건축물대장 대수선·증축·개축·용도변경) — 국토교통부 건축HUB 건축인허가 정보
#   · 공공데이터포털 '건축HUB_건축인허가정보 서비스'(건축인허가 기본개요·대수선 등)의 공개 자료를
#     공개 MCP 서버(mcp.gomdori.app/archhub, data.go.kr 실측값 그대로)로 조회해 필지별 연혁을 파싱한다.
#   · 응답에 없는 항목은 만들어 내지 않는다(조회 실패 시 ok=False, 이력 없음은 events=[]).
#   · 과호출 방지를 위해 7일 캐시한다.
# ---------------------------------------------------------------------------
ARCHHUB_MCP_URL = "https://mcp.gomdori.app/archhub"
PERMIT_HISTORY_TTL = 7 * 86400
PERMIT_HISTORY_SOURCE = "건축HUB 건축인허가 (공공데이터포털 data.go.kr)"
PERMIT_HISTORY_NOTE = "건축HUB 인허가·철거멸실·가설건축물 대장 기준 — 등재 지연·누락 가능. 건축물대장 열람으로 대조해 확정하세요."
PERMIT_ALTER_TYPES = ("증축", "개축", "대수선", "용도변경", "재축", "이전")
PERMIT_REMODEL_TYPES = ("증축", "개축", "대수선", "용도변경")


def _parse_permit_history_text(txt):
    """archhub parcel_history 응답 텍스트 → 이벤트 목록."""
    events = []
    cur = None
    for raw in str(txt or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("■"):
            body = line.lstrip("■ ").strip()
            m = re.match(r"(\d{4}-\d{2}-\d{2})\s*(\S+)\s*[—\-]\s*(.*)$", body)
            if not m:
                cur = None
                continue
            tail = m.group(3).strip()
            name = ""
            if " — " in tail:
                tail, name = tail.split(" — ", 1)
                name = name.strip()
            parts = [p.strip() for p in tail.split("·") if p.strip()]
            gubun = parts[0] if parts and len(parts[0]) <= 8 and not parts[0].startswith("(") else ""
            if parts and parts[0].startswith("("):
                gubun = ""
            use = parts[1] if gubun and len(parts) > 1 else (parts[0] if not gubun and parts else "")
            area_txt = ""
            for p in parts:
                if p.startswith("연면적") or "존치만료" in p:
                    area_txt = (area_txt + " · " + p).strip(" · ") if area_txt else p
            cur = {
                "date": m.group(1), "kind": m.group(2), "gubun": gubun,
                "use": use, "area_text": area_txt, "name": name, "progress": "",
            }
            events.append(cur)
        elif cur is not None and (line.startswith("착공") or line.startswith("사용승인") or "사용승인" in line):
            cur["progress"] = line
    return events


def _permit_history_cached(pnu):
    """PNU → 건축 인허가 이력(대수선·증축·개축·용도변경 포함). 조회 실패는 None(캐시 안 함)."""
    if not (isinstance(pnu, str) and re.fullmatch(r"\d{19}", pnu or "")):
        return None
    key = f"permit_hist3:{pnu}"
    hit = _app()._cache_read(key, PERMIT_HISTORY_TTL)
    if hit is not None:
        return hit or None
    sg, bd = pnu[:5], pnu[5:10]
    try:
        bun = str(int(pnu[11:15]))
        ji = str(int(pnu[15:19]))
    except Exception:
        return None
    payload = {
        "jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": {"name": "parcel_history", "arguments": {"sigungu_code": sg, "bdong_code": bd, "bun": bun, "ji": ji}},
    }
    try:
        r = requests.post(
            ARCHHUB_MCP_URL, json=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream"},
            timeout=4.0,
        )
        if r.status_code != 200:
            return None
        r.encoding = "utf-8"
        msg = None
        buf = []
        for line in r.text.splitlines():
            line = line.rstrip("\r")
            if line.startswith("data:"):
                buf.append(line[5:].strip())
            elif not line.strip() and buf:
                try:
                    msg = json.loads("\n".join(buf))
                except Exception:
                    msg = None
                buf = []
                if msg is not None:
                    break
        if msg is None and buf:
            try:
                msg = json.loads("\n".join(buf))
            except Exception:
                msg = None
        if not isinstance(msg, dict) or "result" not in msg:
            return None
        res = msg.get("result") or {}
        content = res.get("content") or []
        txt = ""
        for c in content:
            if isinstance(c, dict) and c.get("type") == "text":
                txt = c.get("text") or ""
                break
        if not txt:
            txt = ((res.get("structuredContent") or {}).get("result")) or ""
        if not txt:
            return None
    except Exception:
        return None
    if "NOT_FOUND" in txt or "필지 연혁 없음" in txt:
        out = {
            "ok": True, "source": PERMIT_HISTORY_SOURCE, "events": [], "alterations": [],
            "remodel": False, "badge": "", "note": "건축HUB 건축인허가 대장에서 이 필지의 인허가 이력을 찾지 못했습니다(등재 누락 가능). " + PERMIT_HISTORY_NOTE,
        }
        _app()._cache_write(key, out)
        return out
    events = _parse_permit_history_text(txt)
    alters = [e for e in events if e.get("gubun") in PERMIT_ALTER_TYPES]
    remodels = [e for e in alters if e.get("gubun") in PERMIT_REMODEL_TYPES]
    badge = ""
    if remodels:
        latest = sorted(remodels, key=lambda e: e.get("date") or "")[-1]
        badge = f"리모델링({latest['gubun']} {str(latest.get('date') or '')[:7]})"
    out = {
        "ok": True, "source": PERMIT_HISTORY_SOURCE, "events": events, "alterations": alters,
        "remodel": bool(remodels), "badge": badge, "note": PERMIT_HISTORY_NOTE,
    }
    _app()._cache_write(key, out)
    return out


EXPOS_API_URL = "https://apis.data.go.kr/1613000/BldRgstHubService/getBrExposPubuseAreaInfo"
EXPOS_TTL_SEC = 7 * 86400
EXPOS_NUM_ROWS = 100   # 공공데이터포털 API 페이지당 최대 100행(요청해도 100행 상한)
# [2026.12.27.12] 대형 단지 전유부 살리기 — 기존엔 3쪽(300행)만 읽고 '대형 단지'로 빈 응답을 내려줬다.
#   페이지를 3개씩 병렬 조회하면 16쪽(1,520행, 초읍동 505 1호동)도 6초 안팎에 받는다 → 상한 25쪽(2,500행).
EXPOS_MAX_PAGES = 25
EXPOS_PAGE_BUDGET_SEC = 45.0
EXPOS_PAGE_WORKERS = 3
EXPOS_MAX_ROOMS = 900
EXPOS_LARGE_TOTAL = 400
DONG_API_URL = "https://apis.data.go.kr/1613000/BldRgstHubService/"
DONG_TTL_SEC = 7 * 86400
DONG_FLR_MAX_PAGES = 3
EXPOS_SOURCE = "국토교통부 건축HUB 건축물대장 전유공용면적 (공공데이터포털)"


def _expos_api_key():
    return (os.environ.get("DATA_GO_KR_KEY") or os.environ.get("PUBLIC_DATA_KEY") or "").strip()


def _flr_rank(name):
    s = str(name or "").strip().upper()
    if not s:
        return -9999
    m = re.match(r"^(?:옥탑|PH|RF|R)\s*(\d*)", s)
    if m:
        return 10000 + (int(m.group(1)) if m.group(1) else 1)
    m = re.match(r"^B\s*(\d+)", s) or re.match(r"^지\s*하?\s*(\d+)", s)
    if m:
        return -int(m.group(1))
    if s in ("지", "지하", "B"):
        return -1
    if "지" not in s:
        m = re.search(r"(\d+)", s)
        if m:
            return int(m.group(1))
    return -9999


def _expos_fetch_page(key, sigungu, bjdong, plat_gb, bun, ji, page_no, dong_nm=None):
    params = {
        "serviceKey": key, "sigunguCd": sigungu, "bjdongCd": bjdong,
        "platGbCd": plat_gb, "bun": bun, "ji": ji,
        "numOfRows": EXPOS_NUM_ROWS, "pageNo": page_no, "_type": "json",
    }
    # 특정 동(예: 1호동·상가동)만 골라 조회할 때 공공데이터포털 dongNm 필터를 붙인다(전체 수천 행을 받지 않는다).
    # [2026.12.27.12] dongNm 은 건축물대장 원문 동명과 정확히 일치해야 한다('1호' → 0행, '1호동' → 1,520행).
    if dong_nm:
        params["dongNm"] = str(dong_nm).strip()
    r = requests.get(EXPOS_API_URL, params=params, timeout=20)
    txt = r.text or ""
    if not txt.lstrip().startswith("{"):
        return [], 0, "nxml"
    try:
        j = r.json()
    except Exception:
        return [], 0, "nxml"
    resp = j.get("response") if isinstance(j.get("response"), dict) else {}
    hdr = resp.get("header") or {}
    body = resp.get("body") or {}
    items = body.get("items") or {}
    if isinstance(items, dict):
        items = items.get("item") or []
    if isinstance(items, dict):
        items = [items]
    if not isinstance(items, list):
        items = []
    try:
        total = int(body.get("totalCount") or 0)
    except Exception:
        total = 0
    code = str(hdr.get("resultCode") or hdr.get("returnReasonCode") or "")
    return [it for it in items if isinstance(it, dict)], total, code


def _expos_fetch_page_retry(key, sigungu, bjdong, plat_gb, bun, ji, page_no, dong_nm=None, tries=3):
    """전유부 1쪽 조회 + 간헐 비JSON(과호출 제한)·빈 응답이면 백오프 재시도."""
    items, total, code = [], 0, ""
    for k in range(tries):
        try:
            items, total, code = _expos_fetch_page(key, sigungu, bjdong, plat_gb, bun, ji, page_no, dong_nm=dong_nm)
        except Exception:
            items, total, code = [], 0, "exc"
        if items:
            return items, total, code
        # 정상 JSON 응답인데 0행이면(그 동명·쪽에 자료 없음) 더 기다리지 않는다.
        if code and code not in ("nxml", "exc") and total == 0:
            return items, total, code
        if k < tries - 1:
            time.sleep(0.45 * (k + 1))
    return items, total, code


def _expos_fetch_all(key, sigungu, bjdong, plat_gb, bun, ji, max_pages, budget_sec, dong_nm=None):
    """전유공용면적 목록을 1쪽(총건수 확인) → 나머지 쪽 병렬(3개) 조회로 모은다.

    반환: (rows, total, ok_json, partial, pages_planned, pages_capped)
      · partial     — 시간 초과·일부 쪽 실패로 total 에 못 미친 상태(캐시하지 말 것)
      · pages_capped — total 이 max_pages 상한을 넘어 일부러 덜 받은 상태(대형 단지)
    """
    deadline = time.time() + max(1.0, float(budget_sec))
    rows, total, ok_json, partial, pages_capped = [], 0, False, False, False
    first, page_total, code = _expos_fetch_page_retry(key, sigungu, bjdong, plat_gb, bun, ji, 1, dong_nm=dong_nm)
    if code and code != "nxml":
        ok_json = True
    if page_total:
        total = page_total
    if not first:
        return rows, total, ok_json, False, 1, False
    rows.extend(first)
    if len(first) < EXPOS_NUM_ROWS:
        return rows, total, ok_json, False, 1, False
    if total and len(rows) >= total:
        return rows, total, ok_json, False, 1, False
    if total:
        need = int(math.ceil(total / float(EXPOS_NUM_ROWS)))
        pages = min(max_pages, need)
        pages_capped = need > max_pages
        page_nos = list(range(2, pages + 1))
        if page_nos:
            def _one(p):
                if time.time() > deadline:
                    return p, [], 0, "timeout"
                it, pt, cd = _expos_fetch_page_retry(key, sigungu, bjdong, plat_gb, bun, ji, p, dong_nm=dong_nm)
                return p, it, pt, cd
            try:
                with ThreadPoolExecutor(max_workers=EXPOS_PAGE_WORKERS) as ex:
                    for p, it, pt, cd in ex.map(_one, page_nos):
                        if cd and cd != "nxml":
                            ok_json = True
                        if pt and pt > total:
                            total = pt
                        if it:
                            rows.extend(it)
                        else:
                            partial = True
            except Exception:
                partial = True
        if total and len(rows) < total:
            partial = True
        return rows, total, ok_json, partial, pages, pages_capped
    # totalCount 를 못 받은 경우 — 순서대로 짧은 쪽이 나올 때까지
    pages = 1
    for p in range(2, max_pages + 1):
        if time.time() > deadline:
            partial = True
            break
        it, pt, cd = _expos_fetch_page_retry(key, sigungu, bjdong, plat_gb, bun, ji, p, dong_nm=dong_nm)
        if cd and cd != "nxml":
            ok_json = True
        pages = p
        if pt and pt > total:
            total = pt
        if not it:
            break
        rows.extend(it)
        if len(it) < EXPOS_NUM_ROWS:
            break
        if total and len(rows) >= total:
            break
    if total and len(rows) < total:
        partial = True
    return rows, total, ok_json, partial, pages, False


def _expos_dong_param(dong):
    """dongNm 필터 값 — 건축물대장 원문 동명 그대로('1호동'·'상가동'·'104동').
    [2026.12.27.12] 기존 코드는 끝 '동'을 떼어 '1호'로 보내 0행을 받았다(초읍동 505 1호동 1,520행 누락)."""
    s = re.sub(r"\s+", "", str(dong or ""))
    if not s:
        return ""
    if s.endswith("동"):
        return s
    if re.fullmatch(r"\d+", s) or re.fullmatch(r"\d+호", s) or re.fullmatch(r"[가-힣A-Za-z]+(동|호)", s):
        return s + "동"
    return s + "동" if re.fullmatch(r"[가-힣A-Za-z0-9]+", s) else s


def _expos_dong_candidates(dong):
    """dongNm 조회 후보 — [원문 동명, '동' 유무를 바꾼 대체 후보].
    [2026.12.27.14] 국토부 원본은 건물마다 동명 표기가 다르다.
      · 초읍동 505 = '1호동' (표제부·전유부 원문 그대로)
      · 사직동 1041 = '104'   (표제부는 '104동'으로 보이지만 전유부 dongNm 은 '104')
    원문(예: '104동'/'1호동')을 먼저 조회하고 0건이면 '동'을 뗀 후보('104'/'1호')로,
    반대로 '동' 없는 입력이면 '동'을 붙인 후보로 폴백한다."""
    raw = re.sub(r"\s+", "", str(dong or ""))
    if not raw:
        return []
    if raw.endswith("동") and len(raw) > 1:
        alt = raw[:-1]
    else:
        alt = raw + "동"
    out = [raw]
    if alt and alt not in out:
        out.append(alt)
    return out


# [2026.12.27.1] 공급면적 = 전용 + 주거공용(계단·복도·벽체·승강기 등).
# 지하주차장·기계실·경비실·주민공동시설 같은 기타공용(부대시설·복리시설)은 공급면적에서 뺀다.
# (예: 사직동 1041 104동 2103호 전용 124.74 + 주거공용 38.49 = 163.22㎡ → 49평형, 502호 112.79 + 37.55 = 150.34㎡ → 45평형)
EXPOS_COMMON_EXCLUDE_WORDS = (
    "지하주차장", "주차장", "기계실", "전기실", "발전기실", "경비실", "관리사무실", "방재실",
    "MDF", "경로당", "보육시설", "주민공동시설", "택배", "도서관", "펌프", "휀룸", "물탱크",
    "정화조", "계량기", "조경", "어린이집", "노인정", "상가", "주차",
)
EXPOS_COMMON_INCLUDE_WORDS = ("계단", "복도", "벽체", "홀", "승강기", "엘리베이터", "E.V")


def _expos_is_residential_common(excl_use, part_use, etc_purps):
    """공용 행 하나가 주거공용(공급면적에 포함)인지 판별한다."""
    u = str(part_use or "").strip()
    e = str(etc_purps or "").strip()
    ex = str(excl_use or "").strip()
    if any(k in e for k in EXPOS_COMMON_EXCLUDE_WORDS):
        return False
    if any(k in e for k in EXPOS_COMMON_INCLUDE_WORDS):
        return True
    # 용도 구분이 전유와 같은 공용(예: mainPurpsCdNm '아파트' 공용 = 계단·복도·벽체)
    if ex and u and u == ex:
        return True
    return False


def _expos_build_rooms(rows_all, max_rooms=None):
    """전유공용면적 API 행 목록 → 호실별 명세(전유·주거공용·기타공용·공급면적·공급평형·층·용도) 목록."""
    rooms, dong_order = {}, []
    for it in rows_all:
        dong = str(it.get("dongNm") or "").strip()
        ho = str(it.get("hoNm") or "").strip()
        if not ho:
            continue
        kind = str(it.get("exposPubuseGbCdNm") or it.get("exposPubuseGbCd") or "").strip()
        is_common = ("공용" in kind)
        try:
            area = float(it.get("area") or 0)
        except Exception:
            area = 0.0
        flr_nm = str(it.get("flrNoNm") or "").strip()
        k = (dong, ho)
        r = rooms.get(k)
        if r is None:
            r = {
                "dong": dong, "ho": ho, "floor": "",
                "exclusive_m2": 0.0, "common_m2": 0.0, "use": "", "_common_parts": [],
            }
            rooms[k] = r
        if is_common:
            r["common_m2"] += area
            r["_common_parts"].append((
                str(it.get("mainPurpsCdNm") or it.get("mainPurps") or "").strip(),
                str(it.get("etcPurps") or "").strip(),
                area,
            ))
        else:
            r["exclusive_m2"] += area
            # 전유 행에서만 층을 읽는다(공용 행의 flrNoNm은 '계단실·엘리베이터' 같은 공용부분 이름)
            if not r["floor"] and flr_nm and flr_nm not in ("각층",):
                r["floor"] = flr_nm
            if not r["use"]:
                r["use"] = str(it.get("mainPurpsCdNm") or it.get("mainPurps") or "").strip()
        if not r["floor"] and (not is_common) and it.get("flrNo") not in (None, 0, "0"):
            r["floor"] = "%s층" % it.get("flrNo")
        if dong and dong not in dong_order:
            dong_order.append(dong)

    def _dong_key(d):
        m = re.search(r"(\d+)", d or "")
        return (int(m.group(1)) if m else 99999, d or "")

    dong_order.sort(key=_dong_key)
    rlist = []
    for r in rooms.values():
        ex = round(r["exclusive_m2"], 2)
        cm_all = round(r["common_m2"], 2)
        res_c = 0.0
        oth_c = 0.0
        for (p_use, p_etc, p_area) in (r.get("_common_parts") or []):
            if _expos_is_residential_common(r.get("use") or "", p_use, p_etc):
                res_c += p_area
            else:
                oth_c += p_area
        res_c = round(res_c, 2)
        oth_c = round(oth_c, 2)
        if res_c > 0:
            common_use = res_c
            common_other = oth_c
            supply = round(ex + res_c, 2)
        else:
            # 주거공용 행을 못 가릴 때(예: 상가·업무용)는 기존처럼 전 공용을 합산한다
            common_use = cm_all
            common_other = 0.0
            supply = round(ex + cm_all, 2)
        rlist.append({
            "dong": r["dong"], "floor": r["floor"], "ho": r["ho"],
            "exclusive_m2": ex, "common_m2": common_use, "other_common_m2": common_other,
            "supply_m2": supply,
            "supply_p": round(supply / _app().PY_SQM, 1),
            "supply_pyeong": int(round(supply / _app().PY_SQM)),
            "use": r["use"],
        })
    rlist.sort(key=lambda x: (_dong_key(x["dong"]), _flr_rank(x["floor"]), x["ho"]))
    truncated = bool(max_rooms and len(rlist) > max_rooms)
    if truncated:
        rlist = rlist[:max_rooms]
    dongs = []
    for d in dong_order:
        name = d if (not d or d.endswith("동")) else (d + "동")
        cnt = sum(1 for x in rooms.values() if x["dong"] == d)
        dongs.append({"name": name or "본관", "room_count": cnt})
    return rlist, dongs, len(rooms), truncated


def _exclusive_parts_info(pnu):
    """건축물대장 전유공용면적 API → 공동주택 호실 명세(동·층·호·전유/공용면적) 7일 캐시.

    [2026.12.27.12] 페이지 병렬 조회(3개) + 재시도로 대형 단지(예: 초읍동 505 = 1,535행/16쪽)도
    호실 명세를 끝까지 받는다. 상한(25쪽 = 2,500행)을 넘는 초대형 단지(예: 사직동 1041 = 7,472행)만
    기존처럼 large 로 두고, 화면은 동별 지연 조회(/api/exclusive_dong)·공급평형 선택으로 보완한다.
    """
    out = {
        "available": False, "rooms": [], "dongs": [], "room_count": 0, "truncated": False,
        "source": EXPOS_SOURCE, "note": "",
    }
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        out["note"] = "필지번호(PNU)가 없어 호실 명세를 조회하지 않았습니다."
        return out
    key = _expos_api_key()
    if not key:
        out["note"] = "공공데이터포털 인증키가 없어 호실 명세(전유부)를 조회하지 못했습니다."
        return out
    ck = "expos:v5:" + pnu
    hit = _app()._cache_read(ck, EXPOS_TTL_SEC)
    if hit is not None:
        return hit
    sigungu, bjdong = pnu[:5], pnu[5:10]
    plat_gb = "1" if pnu[10] == "2" else "0"
    bun, ji = pnu[11:15], pnu[15:19]
    try:
        rows_all, total, ok_json, partial, _pages, capped = _expos_fetch_all(
            key, sigungu, bjdong, plat_gb, bun, ji, EXPOS_MAX_PAGES, EXPOS_PAGE_BUDGET_SEC
        )
    except Exception as e:
        out["note"] = "전유부 조회 실패: " + str(e)[:90]
        return out
    if not rows_all:
        # [2026.12.27.1] 비JSON(간헐 제한)·실패 응답을 '전유부 없음'으로 7일 캐시하지 않는다.
        if not ok_json:
            out["note"] = "공공데이터포털 응답이 일시적으로 비어 있습니다. 잠시 후 다시 조회해 주세요."
            return out
        out["note"] = "건축물대장에 전유부(호실 명세) 정보가 없습니다."
        # [2026.12.27.14] 빈 응답(room_count 0)은 7일 캐시하지 않는다 — 다음 조회에서 다시 확인.
        return out
    if capped and total and total > EXPOS_MAX_PAGES * EXPOS_NUM_ROWS:
        # 상한(2,500행)을 넘는 초대형 단지 — 호실 전체 명세는 동별 지연 조회로 보여 준다.
        out["note"] = "초대형 단지(전유부 %d행)라 호실 전체 명세 대신 동별 층별현황으로 표시합니다. 동을 열면 호실을 불러옵니다." % total
        out["large"] = True
        out["rows_total"] = total
        _app()._cache_write(ck, out)
        return out
    rlist, dongs, room_count, truncated = _expos_build_rooms(rows_all, EXPOS_MAX_ROOMS)
    out["available"] = bool(rlist)
    out["rooms"] = rlist
    out["dongs"] = dongs
    out["room_count"] = room_count
    out["truncated"] = truncated
    out["rows_read"] = len(rows_all)
    out["rows_total"] = total
    out["partial_pages"] = bool(partial)
    out["note"] = (
        "건축물대장 전유부 기준 호실별 전용·주거공용·공급면적입니다(공급 = 전용 + 주거공용, 지하주차장 등 기타공용 제외)."
        + (f" (호실 {room_count}개 중 {EXPOS_MAX_ROOMS}개까지 표시)" if truncated else "")
        + (f" (응답 지연으로 {len(rows_all)}/{total}행까지만 확인 — 다시 조회하면 이어서 불러옵니다)" if partial and total else "")
    )
    # 일부 쪽을 못 받은 응답·빈 응답(room_count 0)은 7일 캐시하지 않는다.
    if not partial and room_count > 0:
        _app()._cache_write(ck, out)
    return out


EXPOS_DONG_MAX_PAGES = 25          # 동 하나(예: 1호동·104동)의 전유부 전체 페이지를 읽는다
EXPOS_DONG_PAGE_BUDGET_SEC = 45.0  # 안전 상한 — 이 시간을 넘기면 중단하고 받은 만큼 반환
EXPOS_DONG_TTL_SEC = 7 * 86400


def _exclusive_dong_info(pnu, dong):
    """건축물대장 전유공용면적 API — 특정 동(예: 1호동·상가동·104동) 전유부만 dongNm 필터로 지연 조회(7일 캐시).

    [2026.12.27.12] dongNm 은 원문 동명 그대로 보낸다('1호동'). 기존엔 '동'을 떼어 '1호'로 보내
    초읍동 505 1호동(1,520행)이 0행으로 돌아와 '전유부 없음'이 7일 캐시됐다.
    [2026.12.27.14] 원문 그대로 먼저 조회하고 0건이면 '동' 유무를 바꾼 후보로 자동 폴백한다.
    사직동 1041 은 전유부 dongNm 이 '104'(동 없음)라 '104동' 그대로는 0건이었다.
    빈 응답(room_count 0)은 절대 7일 캐시하지 않는다. 캐시 키는 expos_dong:v6:.
    """
    out = {
        "available": False, "dong": str(dong or ""), "rooms": [], "dongs": [], "room_count": 0, "truncated": False,
        "source": EXPOS_SOURCE, "note": "",
    }
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        out["note"] = "필지번호(PNU)가 없어 호실 명세를 조회하지 않았습니다."
        return out
    cands = _expos_dong_candidates(dong)
    if not cands:
        out["note"] = "동 이름이 없어 호실 명세를 조회하지 않았습니다."
        return out
    out["dong"] = cands[0]
    key = _expos_api_key()
    if not key:
        out["note"] = "공공데이터포털 인증키가 없어 호실 명세(전유부)를 조회하지 못했습니다."
        return out
    # 후보 중 어느 이름으로 캐시돼 있어도 그대로 재사용(이전 성공 응답의 폴백 이름 포함)
    for cand in cands:
        hit = _app()._cache_read("expos_dong:v6:" + pnu + ":" + cand, EXPOS_DONG_TTL_SEC)
        if hit is not None:
            return hit
    sigungu, bjdong = pnu[:5], pnu[5:10]
    plat_gb = "1" if pnu[10] == "2" else "0"
    bun, ji = pnu[11:15], pnu[15:19]
    rows_all, total, ok_json, partial_pages, pages_planned, capped = [], 0, False, False, 0, False
    used = cands[0]
    fetch_err = ""
    for cand in cands:
        try:
            rows_all, total, ok_json, partial_pages, pages_planned, capped = _expos_fetch_all(
                key, sigungu, bjdong, plat_gb, bun, ji, EXPOS_DONG_MAX_PAGES, EXPOS_DONG_PAGE_BUDGET_SEC, dong_nm=cand
            )
        except Exception as e:
            rows_all, total, ok_json, partial_pages, pages_planned, capped = [], 0, False, False, 0, False
            fetch_err = str(e)[:90]
        if rows_all:
            used = cand
            break
        # 0건이면 다음 후보('동'을 뗀/붙인 이름)로 자동 재조회한다.
    if not rows_all:
        if fetch_err and not ok_json:
            out["note"] = "전유부 조회 실패: " + fetch_err
            return out
        # [2026.12.27.1] 비JSON(간헐 제한)·실패 응답을 '전유부 없음'으로 7일 캐시하지 않는다.
        if not ok_json:
            out["note"] = "공공데이터포털 응답이 일시적으로 비어 있습니다. 잠시 후 다시 조회해 주세요."
            return out
        # [2026.12.27.14] 빈 응답(room_count 0)은 절대 7일 캐시하지 않는다 — 캐시 쓰기 생략.
        out["note"] = "%s 전유부(호실 명세) 정보가 건축물대장에 없습니다." % cands[0]
        return out
    dparam = used
    out["dong"] = dparam
    rlist, dongs, room_count, truncated = _expos_build_rooms(rows_all, EXPOS_MAX_ROOMS)
    out["available"] = bool(rlist)
    out["rooms"] = rlist
    out["dongs"] = dongs
    out["room_count"] = room_count
    out["truncated"] = truncated
    partial_pages = bool((not capped) and total and len(rows_all) < total)
    out["partial_pages"] = partial_pages
    out["rows_read"] = len(rows_all)
    out["rows_total"] = total
    out["note"] = (
        "건축물대장 전유부 기준 %s 호실별 전용·주거공용·공급면적입니다(공급 = 전용 + 주거공용, 지하주차장 등 기타공용 제외)." % dparam
        + (f" (호실 {room_count}개 중 {len(rlist)}개까지 표시)" if truncated else "")
        + (f" (응답 지연으로 {len(rows_all)}/{total}행까지만 확인 — 다음 조회에서 이어서 불러옵니다)" if partial_pages else "")
    )
    # 일부 쪽을 못 받은 응답·빈 응답은 7일 캐시하지 않는다(다음 조회에서 이어서 전체 조회).
    if not partial_pages and room_count > 0:
        _app()._cache_write("expos_dong:v6:" + pnu + ":" + dparam, out)
    return out


def _bldhub_get(op, key, sigungu, bjdong, plat_gb, bun, ji, page_no, num_rows=100):
    params = {
        "serviceKey": key, "sigunguCd": sigungu, "bjdongCd": bjdong,
        "platGbCd": plat_gb, "bun": bun, "ji": ji,
        "numOfRows": num_rows, "pageNo": page_no, "_type": "json",
    }
    r = requests.get(DONG_API_URL + op, params=params, timeout=9)
    txt = r.text or ""
    if not txt.lstrip().startswith("{"):
        return [], 0
    try:
        j = r.json()
    except Exception:
        return [], 0
    resp = j.get("response") if isinstance(j.get("response"), dict) else {}
    body = resp.get("body") or {}
    items = body.get("items") or {}
    if isinstance(items, dict):
        items = items.get("item") or []
    if isinstance(items, dict):
        items = [items]
    if not isinstance(items, list):
        items = []
    try:
        total = int(body.get("totalCount") or 0)
    except Exception:
        total = 0
    return [it for it in items if isinstance(it, dict)], total


# ══════════════════════════════════════════════════════════════════════════════
# [2027.01.01.20] .86 3번 — 건축물대장 보기 팝업 전용 건축HUB 원본 직결
#   · 사용자가 ‘건축물대장 보기’를 눌렀을 때만 호출되는 별도 조회다(일반 필지 첫 조회 흐름·속도는 그대로).
#   · getBrTitleInfo(표제부·다동 전체) · getBrRecapTitleInfo(총괄표제부) · getBrFlrOulnInfo(층별개요)
#     · getBrExposPubuseAreaInfo(전유공용면적 표본) · getBrBasisOulnInfo(기본개요: 용도지역) 를 병렬 조회하고
#     · 건축 인허가 이력(_permit_history_cached)을 곁들인다.
#   · 소유자 성명·지분 등 개인정보는 요청하지도, 응답에 담지도 않는다.
#   · 30일 장기 캐시(_lc_get/_lc_put kind="ledger")로 재조회는 외부 호출 0회.
#   · 원본 조회 실패·빈 응답은 캐시하지 않고 ok=False 로 돌려줘 화면이 기존 자료로 자동 폴백한다.
# ══════════════════════════════════════════════════════════════════════════════
LEDGER_LONG_KIND = "ledger"
LEDGER_SOURCE = "국토교통부 건축HUB 건축물대장 원본 (공공데이터포털)"
LEDGER_TITLE_MAX_PAGES = 3
LEDGER_FLR_MAX_PAGES = 6
LEDGER_FLR_MAX_ROWS = 600
LEDGER_EXPOS_SAMPLE_ROWS = 12
LEDGER_BUDGET_SEC = 12.0


def _bldhub_query(op, key, pnu, page_no=1, num_rows=100, extra=None, timeout=9.0):
    """건축HUB 건축물대장 API 1쪽 → (items, total, ok). ok=False 는 응답 실패(비JSON·오류코드·예외)."""
    sigungu, bjdong = pnu[:5], pnu[5:10]
    plat_gb = "1" if pnu[10] == "2" else "0"
    bun, ji = pnu[11:15], pnu[15:19]
    params = {
        "serviceKey": key, "sigunguCd": sigungu, "bjdongCd": bjdong,
        "platGbCd": plat_gb, "bun": bun, "ji": ji,
        "numOfRows": num_rows, "pageNo": page_no, "_type": "json",
    }
    if extra:
        params.update(extra)
    try:
        r = requests.get(DONG_API_URL + op, params=params, timeout=timeout)
        txt = r.text or ""
        if not txt.lstrip().startswith("{"):
            return [], 0, False
        j = r.json()
    except Exception:
        return [], 0, False
    resp = j.get("response") if isinstance(j.get("response"), dict) else {}
    hdr = resp.get("header") or {}
    body = resp.get("body") or {}
    code = str(hdr.get("resultCode") or hdr.get("returnReasonCode") or "").strip()
    items = body.get("items") or {}
    if isinstance(items, dict):
        items = items.get("item") or []
    if isinstance(items, dict):
        items = [items]
    if not isinstance(items, list):
        items = []
    try:
        total = int(body.get("totalCount") or 0)
    except Exception:
        total = 0
    ok = code in ("00", "0", "0000", "") and isinstance(body, dict) and bool(body)
    return [it for it in items if isinstance(it, dict)], total, ok


def _bldhub_fetch_pages(op, key, pnu, max_pages, num_rows=100, budget_sec=LEDGER_BUDGET_SEC):
    """건축HUB 목록 여러 쪽 → (rows, total, partial, ok). 1쪽으로 총건수 확인 후 나머지 쪽은 병렬 조회."""
    deadline = time.time() + max(2.0, float(budget_sec))
    first, total, ok = _bldhub_query(op, key, pnu, 1, num_rows)
    if not ok and not first:
        time.sleep(0.3)
        first, total, ok = _bldhub_query(op, key, pnu, 1, num_rows)
    rows = list(first or [])
    if not ok and not rows:
        return rows, total, False, False
    if total and total > len(rows):
        need = min(int(max_pages), int(math.ceil(total / float(num_rows))))
        pages = list(range(2, need + 1))
        if pages:
            def _one(p):
                if time.time() > deadline:
                    return []
                it, _t, _ok = _bldhub_query(op, key, pnu, p, num_rows)
                return it or []
            try:
                with ThreadPoolExecutor(max_workers=min(4, len(pages))) as ex:
                    for it in ex.map(_one, pages):
                        rows.extend(it)
            except Exception:
                pass
    capped = bool(total and total > int(max_pages) * num_rows)
    want = min(total, int(max_pages) * num_rows) if total else len(rows)
    partial = bool(total and len(rows) < want) or capped
    return rows, total, partial, True


def _ledger_num(v, nd=4):
    try:
        return round(float(v or 0), nd)
    except Exception:
        return 0


def _ledger_int(v):
    try:
        return int(float(v or 0))
    except Exception:
        return 0


def _ledger_txt(v):
    return str(v if v is not None else "").strip()


def _ledger_slim_title(t):
    """표제부·총괄표제부 1행 → 화면에 필요한 실데이터 필드 전부(소유자 성명·지분 등 개인정보 없음).
    [2027.01.01.21] .87 5번 — 건물ID·용적률 산정용 연면적·높이·지붕·부속건축물·호/가구/세대수·주차 상세·승강기·
    내진/에너지/녹색건축 등 응답에 실제 값이 있는 필드를 전부 매핑해 법정 서식의 `미제공`을 없앤다."""
    return {
        "dong": _ledger_txt(t.get("dongNm")), "main_atch": _ledger_txt(t.get("mainAtchGbCdNm")),
        "regstr_kind": _ledger_txt(t.get("regstrKindCdNm")), "bld_nm": _ledger_txt(t.get("bldNm")),
        "mgm_id": _ledger_txt(t.get("mgmBldrgstPk")),
        "plat_plc": _ledger_txt(t.get("platPlc")), "new_plat_plc": _ledger_txt(t.get("newPlatPlc")),
        "plat_area": _ledger_num(t.get("platArea"), 2), "arch_area": _ledger_num(t.get("archArea"), 2),
        "tot_area": _ledger_num(t.get("totArea"), 2), "vl_rat_area": _ledger_num(t.get("vlRatEstmTotArea"), 2),
        "bc_rat": _ledger_num(t.get("bcRat"), 2), "vl_rat": _ledger_num(t.get("vlRat"), 2),
        "main_purps": _ledger_txt(t.get("mainPurpsCdNm")), "etc_purps": _ledger_txt(t.get("etcPurps")),
        "strct": _ledger_txt(t.get("strctCdNm")), "etc_strct": _ledger_txt(t.get("etcStrct")),
        "grnd_flr": _ledger_int(t.get("grndFlrCnt")), "ugrnd_flr": _ledger_int(t.get("ugrndFlrCnt")),
        "hhld_cnt": _ledger_int(t.get("hhldCnt")), "ho_cnt": _ledger_int(t.get("hoCnt")),
        "fmly_cnt": _ledger_int(t.get("fmlyCnt")),
        "tot_pkng": _ledger_int(t.get("totPkngCnt")),
        "indr_mech": _ledger_int(t.get("indrMechUtcnt")), "indr_mech_area": _ledger_num(t.get("indrMechArea"), 2),
        "oudr_mech": _ledger_int(t.get("oudrMechUtcnt")), "oudr_mech_area": _ledger_num(t.get("oudrMechArea"), 2),
        "indr_auto": _ledger_int(t.get("indrAutoUtcnt")), "indr_auto_area": _ledger_num(t.get("indrAutoArea"), 2),
        "oudr_auto": _ledger_int(t.get("oudrAutoUtcnt")), "oudr_auto_area": _ledger_num(t.get("oudrAutoArea"), 2),
        "use_apr_day": _ledger_txt(t.get("useAprDay")), "pms_day": _ledger_txt(t.get("pmsDay")),
        "stcns_day": _ledger_txt(t.get("stcnsDay")), "pmsno_gb": _ledger_txt(t.get("pmsnoGbCdNm")),
        "pmsno_year": _ledger_txt(t.get("pmsnoYear")), "pmsno_kik": _ledger_txt(t.get("pmsnoKikCdNm")),
        "heit": _ledger_num(t.get("heit"), 2), "roof": _ledger_txt(t.get("roofCdNm")), "etc_roof": _ledger_txt(t.get("etcRoof")),
        "main_bld_cnt": _ledger_int(t.get("mainBldCnt")), "atch_bld_cnt": _ledger_int(t.get("atchBldCnt")),
        "atch_bld_area": _ledger_num(t.get("atchBldArea"), 2),
        "ride_elvt": _ledger_int(t.get("rideUseElvtCnt")), "emgen_elvt": _ledger_int(t.get("emgenUseElvtCnt")),
        "crtn_day": _ledger_txt(t.get("crtnDay")),
        "rserthqk_dsgn": _ledger_txt(t.get("rserthqkDsgnApplyYn")), "rserthqk_ablty": _ledger_txt(t.get("rserthqkAblty")),
        "engr_grade": _ledger_txt(t.get("engrGrade")), "engr_rat": _ledger_num(t.get("engrRat"), 2), "engr_epi": _ledger_num(t.get("engrEpi"), 2),
        "gn_bld_grade": _ledger_txt(t.get("gnBldGrade")), "gn_bld_cert": _ledger_int(t.get("gnBldCert")),
        "itg_bld_grade": _ledger_txt(t.get("itgBldGrade")), "itg_bld_cert": _ledger_int(t.get("itgBldCert")),
        "tot_dong_tot_area": _ledger_num(t.get("totDongTotArea"), 2),
    }


def _ledger_slim_floor(f):
    return {
        "dong": _ledger_txt(f.get("dongNm")), "main_atch": _ledger_txt(f.get("mainAtchGbCdNm")),
        "gb": _ledger_txt(f.get("flrGbCdNm")), "floor": _ledger_txt(f.get("flrNoNm")),
        "strct": _ledger_txt(f.get("strctCdNm")), "use": _ledger_txt(f.get("mainPurpsCdNm")),
        "etc": _ledger_txt(f.get("etcPurps")), "area": _ledger_num(f.get("area"), 2),
    }


def _ledger_slim_expos(r):
    return {
        "dong": _ledger_txt(r.get("dongNm")), "ho": _ledger_txt(r.get("hoNm")),
        "floor": _ledger_txt(r.get("flrNoNm")), "gb": _ledger_txt(r.get("exposPubuseGbCdNm")),
        "use": _ledger_txt(r.get("mainPurpsCdNm")), "etc": _ledger_txt(r.get("etcPurps")),
        "area": _ledger_num(r.get("area"), 2),
    }


def _ledger_dong_label(d):
    """건축물대장 동명 표시 — 숫자 동('101'·'1호')만 '동'을 붙이고 '경비실'·'상가동'·'지하주차장' 같은 이름은 그대로 둔다."""
    s = re.sub(r"\s+", "", _ledger_txt(d))
    if not s:
        return "본관"
    if s.endswith("동") or s.endswith("관") or "건축물" in s:
        return s
    if re.fullmatch(r"\d+", s) or re.fullmatch(r"\d+호", s):
        return s + "동"
    return s


def _ledger_building_info(pnu):
    """건축물대장 보기 팝업 전용 건축HUB 원본 → dict (30일 장기 캐시).
    실패·빈 응답은 ok=False 로 돌려주고 캐시하지 않는다(화면이 기존 자료로 폴백 + `대체 자료` 표기)."""
    out = {
        "ok": False, "source": LEDGER_SOURCE, "source_kind": "bldhub", "pnu": _ledger_txt(pnu),
        "titles": [], "recap": [], "floors_by_dong": {}, "floors_total": 0,
        "floors_partial": False, "titles_total": 0, "titles_partial": False,
        "exclusive": {"available": False, "row_total": 0, "rows": [], "dongs": [], "note": ""},
        "permit": None, "basis": {}, "note": "", "fetched_at": "",
    }
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        out["note"] = "필지번호(PNU)가 없어 건축HUB 원본을 조회하지 못했습니다."
        return out
    a = _app()
    # [2027.01.01.21] .87 5번 — 표제부 실필드 확장(건물ID·높이·지붕·주차 상세 등)으로 캐시 키 버전업(v1 → v2)
    lckey = "v2:" + pnu
    hit = a._lc_get(LEDGER_LONG_KIND, lckey)
    if hit is not None:
        return hit
    key = _expos_api_key()
    if not key:
        out["note"] = "공공데이터포털 인증키가 없어 건축HUB 원본을 조회하지 못했습니다."
        return out
    futs = {}
    pool = ThreadPoolExecutor(max_workers=6)
    try:
        futs["title"] = pool.submit(_bldhub_fetch_pages, "getBrTitleInfo", key, pnu, LEDGER_TITLE_MAX_PAGES)
        futs["recap"] = pool.submit(_bldhub_fetch_pages, "getBrRecapTitleInfo", key, pnu, 1)
        futs["flr"] = pool.submit(_bldhub_fetch_pages, "getBrFlrOulnInfo", key, pnu, LEDGER_FLR_MAX_PAGES)
        futs["expos"] = pool.submit(_bldhub_query, "getBrExposPubuseAreaInfo", key, pnu, 1, LEDGER_EXPOS_SAMPLE_ROWS)
        futs["basis"] = pool.submit(_bldhub_query, "getBrBasisOulnInfo", key, pnu, 1, 100)
        futs["permit"] = pool.submit(_permit_history_cached, pnu)
    except Exception:
        pass
    deadline = time.time() + LEDGER_BUDGET_SEC

    def _res(name, default):
        f = futs.get(name)
        if f is None:
            return default
        try:
            v = f.result(timeout=max(0.2, deadline - time.time()))
            return default if v is None else v
        except Exception:
            return default

    try:
        t_rows, t_total, t_partial, t_ok = _res("title", ([], 0, False, False))
        if not t_rows:
            out["note"] = ("건축HUB 건축물대장 표제부 응답이 비어 있습니다(건축물대장이 없거나 API 지연)." if t_ok
                           else "건축HUB 건축물대장 API 응답 실패.")
            return out
        out["titles"] = [_ledger_slim_title(t) for t in t_rows]
        out["titles_total"] = int(t_total or len(t_rows))
        out["titles_partial"] = bool(t_partial)
        r_rows, _rt, _rp, _rok = _res("recap", ([], 0, False, False))
        out["recap"] = [_ledger_slim_title(t) for t in (r_rows or [])]
        f_rows, f_total, f_partial, f_ok = _res("flr", ([], 0, False, False))
        floors = [_ledger_slim_floor(f) for f in (f_rows or [])]
        capped_rows = False
        if len(floors) > LEDGER_FLR_MAX_ROWS:
            floors = floors[:LEDGER_FLR_MAX_ROWS]
            capped_rows = True
        out["floors_total"] = int(f_total or len(floors))
        out["floors_partial"] = bool(f_partial or capped_rows)
        by_dong = {}
        for fl in floors:
            lbl = _ledger_dong_label(fl.get("dong"))
            by_dong.setdefault(lbl, []).append(fl)
        for k in list(by_dong.keys()):
            by_dong[k].sort(key=lambda r: -_flr_rank(r.get("floor")))
        out["floors_by_dong"] = by_dong
        ex_rows, ex_total, ex_ok = _res("expos", ([], 0, False))
        ex = out["exclusive"]
        ex["row_total"] = int(ex_total or 0)
        if ex_rows:
            ex["available"] = True
            ex["rows"] = [_ledger_slim_expos(r) for r in ex_rows]
            don = []
            for r in ex["rows"]:
                lbl = _ledger_dong_label(r.get("dong"))
                if lbl and lbl not in don:
                    don.append(lbl)
            ex["dongs"] = don
            ex["note"] = "건축물대장 전유공용면적(전유부) 표본입니다 — 소유자 성명·지분 등 개인정보는 제외."
            # 기존 전유부 캐시(호실 명세)에 동 목록이 있으면 함께 쓴다
            try:
                eh = a._cache_read("expos:v5:" + pnu, EXPOS_TTL_SEC)
                if isinstance(eh, dict) and eh.get("dongs"):
                    for d in eh["dongs"]:
                        nm = _ledger_dong_label((d or {}).get("name") or ((d or {}).get("name") if isinstance(d, dict) else d))
                        if nm and nm not in ex["dongs"]:
                            ex["dongs"].append(nm)
            except Exception:
                pass
        elif ex_total == 0 and ex_ok:
            ex["note"] = "건축물대장에 전유부(전유공용면적) 정보가 없습니다(단독·일반건축물)."
        else:
            ex["note"] = "전유부(전유공용면적) 응답을 받지 못했습니다."
        b_rows, _bt, _bok = _res("basis", ([], 0, False))
        for b in (b_rows or []):
            if _ledger_txt(b.get("jiyukCdNm")) or _ledger_txt(b.get("jiguCdNm")) or _ledger_txt(b.get("guyukCdNm")):
                out["basis"] = {"jiyuk": _ledger_txt(b.get("jiyukCdNm")), "jigu": _ledger_txt(b.get("jiguCdNm")),
                                "guyuk": _ledger_txt(b.get("guyukCdNm"))}
                break
        out["permit"] = _res("permit", None)
        out["ok"] = True
        out["fetched_at"] = time.strftime("%Y-%m-%d %H:%M", time.localtime())
        if out["floors_partial"]:
            out["note"] = (out["note"] + " ").strip() + "층별개요 일부만 표시합니다(전체 %d행)." % out["floors_total"]
        try:
            a._lc_put(LEDGER_LONG_KIND, lckey, out)
        except Exception:
            pass
        return out
    finally:
        try:
            pool.shutdown(wait=False)
        except Exception:
            pass


def _bldhub_get_retry(op, key, sigungu, bjdong, plat_gb, bun, ji, page_no, tries=4):
    items, total = [], 0
    for t in range(tries):
        try:
            items, total = _bldhub_get(op, key, sigungu, bjdong, plat_gb, bun, ji, page_no)
        except Exception:
            items, total = [], 0
        if items:
            return items, total
        time.sleep(0.35 * (t + 1))
    return items, total


def _dong_data(pnu):
    """건축물대장 표제부·층별개요로 동별 목록·층별 현황을 만든다(아파트 등 다동 건물, 7일 캐시)."""
    out = {"available": False, "dongs": [], "floors_by_dong": {}, "source": "국토교통부 건축HUB 건축물대장 표제부·층별개요 (공공데이터포털)", "note": ""}
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return out
    key = _expos_api_key()
    if not key:
        out["note"] = "공공데이터포털 인증키가 없어 동별 현황을 조회하지 못했습니다."
        return out
    ck = "dong:v2:" + pnu
    hit = _app()._cache_read(ck, DONG_TTL_SEC)
    if hit is not None:
        return hit
    phit = _app()._cache_read(ck + ":partial", 600)
    if phit is not None:
        return phit
    sigungu, bjdong = pnu[:5], pnu[5:10]
    plat_gb = "1" if pnu[10] == "2" else "0"
    bun, ji = pnu[11:15], pnu[15:19]
    try:
        titles, _ = _bldhub_get_retry("getBrTitleInfo", key, sigungu, bjdong, plat_gb, bun, ji, 1)
    except Exception as e:
        out["note"] = "표제부 조회 실패: " + str(e)[:80]
        return out
    dongs, seen = [], set()

    def _cnt(v):
        try:
            return int(float(str(v).replace(",", "")).strip() or 0)
        except Exception:
            return 0

    def _title_parking(t):
        """[2026.12.31.9] .55 2번 — 표제부의 옥내·옥외 × 기계·자주식 주차대수 합(또는 총주차수)."""
        tot = _cnt(t.get("totPkngCnt"))
        if tot > 0:
            return tot
        return sum(_cnt(t.get(k)) for k in ("indrMechUtcnt", "oudrMechUtcnt", "indrAutoUtcnt", "oudrAutoUtcnt"))

    for t in titles:
        if str(t.get("mainAtchGbCdNm") or "").strip() == "부속건축물":
            continue
        dn = str(t.get("dongNm") or "").strip()
        if not dn:
            continue
        if dn in seen:
            continue
        seen.add(dn)
        label = dn if dn.endswith("동") else dn + "동"
        dongs.append({
            "name": label, "raw": dn,
            "bld_nm": str(t.get("bldNm") or "").strip(),
            "main_purps": str(t.get("mainPurpsCdNm") or "").strip(),
            "grnd_flr": t.get("grndFlrCnt"), "ugrnd_flr": t.get("ugrndFlrCnt"),
            "tot_area": t.get("totArea"),
            "use_apr_day": str(t.get("useAprDay") or "").strip(),
            "hhld_cnt": _cnt(t.get("hhldCnt")), "parking_cnt": _title_parking(t),
        })
    # 동별 표제부 합산 — 아파트·오피스텔 주차대수·세대수 자동 채움 폴백(클라이언트 ParkingField 공통 키)
    out["parking_total"] = sum(int(d.get("parking_cnt") or 0) for d in dongs)
    out["hhld_total"] = sum(int(d.get("hhld_cnt") or 0) for d in dongs)
    if len(seen) < 2:
        out["note"] = "단일 동 건물이라 동별 탭이 필요 없습니다."
        _app()._cache_write(ck, out)
        return out

    def _dk(d):
        m = re.search(r"(\d+)", d or "")
        return (int(m.group(1)) if m else 99999, d or "")

    dongs.sort(key=lambda x: _dk(x["raw"]))
    floors_all, flr_total = [], 0
    try:
        for page in range(1, DONG_FLR_MAX_PAGES + 1):
            if page > 1:
                time.sleep(0.15)
            items, page_total = _bldhub_get_retry("getBrFlrOulnInfo", key, sigungu, bjdong, plat_gb, bun, ji, page)
            if page_total and page_total > flr_total:
                flr_total = page_total
            if not items:
                break
            floors_all.extend(items)
            if (flr_total and len(floors_all) >= flr_total) or len(items) < 100:
                break
    except Exception:
        floors_all = []
    by_dong = {}
    for f in floors_all:
        dn = str(f.get("dongNm") or "").strip()
        if not dn:
            continue
        label = dn if dn.endswith("동") else dn + "동"
        fl = str(f.get("flrNoNm") or "").strip()
        try:
            ar = float(f.get("area") or 0)
        except Exception:
            ar = 0.0
        row = {
            "floor": fl, "gb": str(f.get("flrGbCdNm") or "").strip(),
            "use": str(f.get("mainPurpsCdNm") or "").strip(),
            "etc": str(f.get("etcPurps") or "").strip(),
            "strct": str(f.get("strctCdNm") or "").strip(),
            "area": round(ar, 1),
        }
        by_dong.setdefault(label, []).append(row)
    listed = {d["name"] for d in dongs}
    by_dong = {k: v for k, v in by_dong.items() if k in listed}
    for k in list(by_dong.keys()):
        by_dong[k].sort(key=lambda r: (-_flr_rank(r["floor"]), r["floor"]))
    out["available"] = bool(by_dong or dongs)
    out["dongs"] = dongs
    out["floors_by_dong"] = by_dong
    out["floors_partial"] = bool(flr_total and len(floors_all) < flr_total)
    out["note"] = "건축물대장 표제부(동별 규모) · 층별개요(동별 층별 용도·면적)입니다."
    if not out["floors_partial"]:
        _app()._cache_write(ck, out)
    else:
        # 부분 수집은 10분만 캐시(곧 다시 시도해 전체를 채운다)
        _app()._cache_write(ck + ":partial", out)
    return out
