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
import os
import re
import sys
import time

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
EXPOS_NUM_ROWS = 100   # 공공데이터포털 API 페이지당 최대 100행
EXPOS_MAX_PAGES = 3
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
    # 특정 동(예: 201 상가동)만 골라 조회할 때 공공데이터포털 dongNm 필터를 붙인다(전체 7천 행을 받지 않는다).
    if dong_nm:
        params["dongNm"] = str(dong_nm).strip()
    r = requests.get(EXPOS_API_URL, params=params, timeout=9)
    txt = r.text or ""
    if not txt.lstrip().startswith("{"):
        return [], 0, "nxml"
    j = r.json()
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
    """건축물대장 전유공용면적 API → 공동주택 호실 명세(동·층·호·전유/공용면적) 7일 캐시."""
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
    ck = "expos:v3:" + pnu
    hit = _app()._cache_read(ck, EXPOS_TTL_SEC)
    if hit is not None:
        return hit
    sigungu, bjdong = pnu[:5], pnu[5:10]
    plat_gb = "1" if pnu[10] == "2" else "0"
    bun, ji = pnu[11:15], pnu[15:19]
    rows_all, total, ok_json = [], 0, False
    try:
        for page in range(1, EXPOS_MAX_PAGES + 1):
            if page > 1:
                time.sleep(0.15)
            items, page_total, code = _expos_fetch_page(key, sigungu, bjdong, plat_gb, bun, ji, page)
            if code and code != "nxml":
                ok_json = True
            if page_total and page_total > total:
                total = page_total
            if not items:
                # 공공데이터포털이 간헐적으로 비JSON(제한) 응답을 줄 때 한 번 더 시도
                time.sleep(0.3)
                items, page_total2, code = _expos_fetch_page(key, sigungu, bjdong, plat_gb, bun, ji, page)
                if code and code != "nxml":
                    ok_json = True
                if page_total2 and page_total2 > total:
                    total = page_total2
                if not items:
                    break
            rows_all.extend(items)
            if (total and len(rows_all) >= total) or len(items) < EXPOS_NUM_ROWS:
                break
    except Exception as e:
        out["note"] = "전유부 조회 실패: " + str(e)[:90]
        return out
    if not rows_all:
        # [2026.12.27.1] 비JSON(간헐 제한)·실패 응답을 '전유부 없음'으로 7일 캐시하지 않는다.
        if not ok_json:
            out["note"] = "공공데이터포털 응답이 일시적으로 비어 있습니다. 잠시 후 다시 조회해 주세요."
            return out
        out["note"] = "건축물대장에 전유부(호실 명세) 정보가 없습니다."
        _app()._cache_write(ck, out)
        return out
    partial = bool(total and len(rows_all) < total)
    if partial and total > EXPOS_LARGE_TOTAL:
        # 대형 단지(예: 아파트 700세대)는 호실 전체 명세를 다 받을 수 없다(페이지당 100행 제한).
        # 이런 단지는 '건물' 탭 동별 층별현황(dong_data)으로 보여 주고, 호실 명세는 생략한다.
        out["note"] = "대형 단지(전유부 %d행)라 호실 전체 명세 대신 동별 층별현황으로 표시합니다." % total
        out["large"] = True
        _app()._cache_write(ck, out)
        return out
    rlist, dongs, room_count, truncated = _expos_build_rooms(rows_all, EXPOS_MAX_ROOMS)
    out["available"] = bool(rlist)
    out["rooms"] = rlist
    out["dongs"] = dongs
    out["room_count"] = room_count
    out["truncated"] = truncated
    out["note"] = (
        "건축물대장 전유부 기준 호실별 전용·주거공용·공급면적입니다(공급 = 전용 + 주거공용, 지하주차장 등 기타공용 제외)."
        + (f" (호실 {room_count}개 중 {EXPOS_MAX_ROOMS}개까지 표시)" if truncated else "")
    )
    _app()._cache_write(ck, out)
    return out


EXPOS_DONG_MAX_PAGES = 25          # [2026.12.27.2] 동 하나(예: 104동)의 전유부 전체 페이지를 읽는다(기존 3쪽 상한 해제)
EXPOS_DONG_PAGE_BUDGET_SEC = 35.0  # 안전 상한 — 이 시간을 넘기면 중단하고 받은 만큼 반환
EXPOS_DONG_TTL_SEC = 7 * 86400


def _exclusive_dong_info(pnu, dong):
    """건축물대장 전유공용면적 API — 특정 동(예: 201 상가동) 전유부만 dongNm 필터로 가볍게 지연 조회(7일 캐시).

    대형 아파트 단지는 전체 전유부가 수천 행(예: 사직동 1041 = 7,472행)이라 통째로 건너뛰고,
    상가 탭에서 선택한 상가동 호실만 이 엔드포인트로 따로 불러온다.
    """
    out = {
        "available": False, "dong": str(dong or ""), "rooms": [], "dongs": [], "room_count": 0, "truncated": False,
        "source": EXPOS_SOURCE, "note": "",
    }
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        out["note"] = "필지번호(PNU)가 없어 호실 명세를 조회하지 않았습니다."
        return out
    dnorm = re.sub(r"\s+", "", str(dong or ""))
    if dnorm.endswith("동"):
        dnorm = dnorm[:-1]
    if not dnorm:
        out["note"] = "동 이름이 없어 호실 명세를 조회하지 않았습니다."
        return out
    out["dong"] = (dnorm + "동") if dnorm.isdigit() else str(dong or "")
    key = _expos_api_key()
    if not key:
        out["note"] = "공공데이터포털 인증키가 없어 호실 명세(전유부)를 조회하지 못했습니다."
        return out
    ck = "expos_dong:v4:" + pnu + ":" + dnorm
    hit = _app()._cache_read(ck, EXPOS_DONG_TTL_SEC)
    if hit is not None:
        return hit
    sigungu, bjdong = pnu[:5], pnu[5:10]
    plat_gb = "1" if pnu[10] == "2" else "0"
    bun, ji = pnu[11:15], pnu[15:19]
    rows_all, total, ok_json = [], 0, False
    deadline = time.time() + EXPOS_DONG_PAGE_BUDGET_SEC
    page_limit_hit = False
    try:
        for page in range(1, EXPOS_DONG_MAX_PAGES + 1):
            if time.time() > deadline:
                page_limit_hit = True
                break
            if page > 1:
                time.sleep(0.08)
            items, page_total, code = _expos_fetch_page(key, sigungu, bjdong, plat_gb, bun, ji, page, dong_nm=dnorm)
            if code and code != "nxml":
                ok_json = True
            if page_total and page_total > total:
                total = page_total
            if not items:
                time.sleep(0.3)
                items, page_total2, code = _expos_fetch_page(key, sigungu, bjdong, plat_gb, bun, ji, page, dong_nm=dnorm)
                if code and code != "nxml":
                    ok_json = True
                if page_total2 and page_total2 > total:
                    total = page_total2
                if not items:
                    break
            rows_all.extend(items)
            if (total and len(rows_all) >= total) or len(items) < EXPOS_NUM_ROWS:
                break
        else:
            page_limit_hit = True
    except Exception as e:
        out["note"] = "전유부 조회 실패: " + str(e)[:90]
        return out
    if not rows_all:
        # [2026.12.27.1] 비JSON(간헐 제한)·실패 응답을 '전유부 없음'으로 7일 캐시하지 않는다.
        if not ok_json:
            out["note"] = "공공데이터포털 응답이 일시적으로 비어 있습니다. 잠시 후 다시 조회해 주세요."
            return out
        out["note"] = "%s동 전유부(호실 명세) 정보가 건축물대장에 없습니다." % dnorm
        _app()._cache_write(ck, out)
        return out
    rlist, dongs, room_count, truncated = _expos_build_rooms(rows_all, EXPOS_MAX_ROOMS)
    out["available"] = bool(rlist)
    out["rooms"] = rlist
    out["dongs"] = dongs
    out["room_count"] = room_count
    out["truncated"] = truncated
    partial_pages = bool(page_limit_hit and (not total or len(rows_all) < total))
    out["partial_pages"] = partial_pages
    out["rows_read"] = len(rows_all)
    out["rows_total"] = total
    out["note"] = (
        "건축물대장 전유부 기준 %s동 호실별 전용·주거공용·공급면적입니다(공급 = 전용 + 주거공용, 지하주차장 등 기타공용 제외)." % dnorm
        + (f" (호실 {room_count}개 중 {len(rlist)}개까지 표시)" if truncated else "")
        + (f" (페이지 응답 지연으로 {len(rows_all)}/{total}행까지만 확인)" if partial_pages else "")
    )
    # 페이지 상한·시간 초과로 덜 받은 응답은 7일 캐시하지 않는다(다음 조회에서 이어서 전체 조회).
    if not partial_pages:
        _app()._cache_write(ck, out)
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
    ck = "dong:" + pnu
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
        })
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
