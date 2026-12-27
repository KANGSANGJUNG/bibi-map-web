import collections
import html as html_lib
import io
import json
import math
import os
import re
import shutil
import sqlite3
import subprocess
import tempfile
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
import requests
from flask import Flask, Response, jsonify, make_response, redirect, request, send_from_directory
from PIL import Image, ImageDraw
import auth_db
import supabase_store
from floor_data import load_floors
from sajik_data import load_public
from store_data import load_stores
from trade_data import load_trades

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__)

# Render 무료 플랜은 임시 디스크만 쓰고 재시작·재배포하면 비워진다.
# SQLite 캐시(cache.db)와 OSM 타일 캐시는 쓰기 가능한 임시 경로(/tmp)에 둔다.
# DATA_DIR(선택)로 폴더를 바꿀 수 있고, CACHE_DB_PATH(선택)로 DB 파일만 따로 지정할 수 있다.
DATA_DIR = os.environ.get("DATA_DIR") or tempfile.gettempdir()
DB_PATH = os.environ.get("CACHE_DB_PATH") or os.path.join(DATA_DIR, "bibi_cache.db")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS geocode_cache (query TEXT PRIMARY KEY, payload TEXT)"
    )
    conn.execute(
        "CREATE TABLE IF NOT EXISTS land_act_cache (pnu TEXT PRIMARY KEY, payload TEXT, ts REAL)"
    )
    conn.execute(
        "CREATE TABLE IF NOT EXISTS live_cache (key TEXT PRIMARY KEY, payload TEXT, ts REAL)"
    )
    return conn


def extract_jibun(text: str):
    t = (text or "").strip()
    # '사직동 98-8' 처럼 동·읍·면·리 뒤에 오는 지번만 취한다 (도로명 주소의 건물번호를 지번으로 오인하지 않게).
    m = re.search(r"(?:동|읍|면|리)\s*산?\s*(\d{1,4})(?:-(\d{1,4}))?", t)
    if not m and re.fullmatch(r"산?\s*\d{1,4}(?:-\d{1,4})?", t):
        m = re.fullmatch(r"산?\s*(\d{1,4})(?:-(\d{1,4}))?", t)
    if not m:
        return None
    bun = str(int(m.group(1)))
    ji = str(int(m.group(2))) if m.group(2) else ""
    return f"{bun}-{ji}" if ji and ji != "0" else bun


def extract_umd(text: str):
    m = re.search(r"([가-힣0-9]+(?:동|읍|면))", text or "")
    return m.group(1) if m else None


_STORE_DATA = None


def _store_payload():
    global _STORE_DATA
    if _STORE_DATA is None:
        _STORE_DATA = load_stores()
    return _STORE_DATA


_FLOOR_DATA = None


def _floor_payload():
    global _FLOOR_DATA
    if _FLOOR_DATA is None:
        _FLOOR_DATA = load_floors()
    return _FLOOR_DATA


def floors_for_pnu(pnu: str):
    """PNU(19자리)에 해당하는 건축물대장 층별현황 목록을 층 순으로 반환한다."""
    ent = (_floor_payload().get("pnu") or {}).get(pnu)
    if not ent:
        return []
    out = []
    for row in ent:
        gb, nm, main_p, etc_p, strct, area, flr_no = row
        out.append(
            {
                "flrGb": gb,
                "flrNoNm": nm,
                "flrNo": flr_no,
                "mainPurps": main_p,
                "etcPurps": etc_p,
                "strct": strct,
                "area": area,
            }
        )
    return out


def _store_floor_key(floor: str):
    s = (floor or "").strip()
    if not s:
        return (2, 999999)
    m = re.fullmatch(r"[Bb](\d+)", s)
    if m:
        return (0, -int(m.group(1)))
    if s in ("지", "지하"):
        return (0, -99)
    if s.isdigit():
        return (1, int(s))
    return (3, 0)


def stores_for_pnu(pnu: str):
    """PNU(19자리)에 해당하는 상가업소 목록을 층 순으로 반환한다."""
    data = _store_payload()
    ent = (data.get("pnu") or {}).get(pnu)
    if not ent:
        return []
    addrs = data.get("addrs") or []
    out = []
    for row in ent:
        nm, cat, flr, ai = row
        out.append(
            {
                "bizesNm": nm,
                "category": cat,
                "floor": flr,
                "ho": "",
                "rdnmAdr": addrs[ai] if 0 <= ai < len(addrs) else "",
            }
        )
    out.sort(key=lambda s: (_store_floor_key(s["floor"]), s["bizesNm"]))
    return out


def pnu_from_query(q: str):
    """'부산광역시 동래구 사직동 98-8' 같은 지번 문자열에서 상가정보 색인용 PNU를 만든다."""
    text = q or ""
    m = re.search(r"(?:동|읍|면|리)\s*(?:산\s*)?(\d{1,4})(?:-(\d{1,4}))?", text)
    if not m:
        return None
    dongs = _store_payload().get("dongs") or []
    hit = None
    for d in dongs:
        if d.get("name") and d["name"] in text and (d.get("sgg") or "") in text:
            hit = d
            break
    if not hit:
        for d in dongs:
            if d.get("name") and d["name"] in text:
                hit = d
                break
    if not hit:
        return None
    bun = m.group(1).zfill(4)
    ji = (m.group(2) or "0").zfill(4)
    gbn = "2" if re.search(r"(?:동|읍|면|리)\s*산", text) else "1"
    return f"{hit['code']}{gbn}{bun}{ji}"


_TRADES_CACHE = None


def _trade_payload():
    global _TRADES_CACHE
    if _TRADES_CACHE is None:
        _TRADES_CACHE = load_trades()
    return _TRADES_CACHE


_APT_KW = ("공동주택", "아파트")
_FAC_KW = ("공장", "창고", "위험물저장", "분뇨", "자원순환", "운수")
_COMM_KW = (
    "근린생활", "업무", "판매", "숙박", "위락", "운동", "의료", "교육연구",
    "문화", "종교", "상가", "소매", "자동차",
    "장례", "동물",
)
_HOUSE_KW = ("단독주택", "다가구", "다중주택")
_ROW_KW = ("다세대", "연립주택", "연립")


def classify_main_purps(main_purps: str) -> str:
    """건축물대장 주용도로 물건 유형(토지/단독주택/상업·업무/공장·창고/아파트/연립·다세대/오피스텔)을 가른다."""
    mp = main_purps or ""
    if "오피스텔" in mp:
        return "오피스텔"
    if any(k in mp for k in _ROW_KW):
        return "연립·다세대"
    if any(k in mp for k in _APT_KW):
        return "아파트"
    if any(k in mp for k in _FAC_KW):
        return "공장·창고"
    if any(k in mp for k in _COMM_KW):
        return "상업·업무"
    if any(k in mp for k in _HOUSE_KW):
        return "단독주택"
    return ""


def _is_vacant_land_building(building) -> bool:
    """건축물대장이 없는 나대지인지 판별한다.

    building 이 없거나, 있어도 연면적·건축면적·지상/지하 층수가 모두 0이면 나대지로 본다.
    (예: 경기 평택시 용이동 662-8 — building=None, 지목 '대' → 기존 '상업·업무' 오분류를 '토지'로 바로잡음)
    건축물대장에 주용도가 있어 유형이 정해진 건물은 이 판별에 닿지 않는다.
    """
    if not building:
        return True
    try:
        tot = float(building.get("tot_area") or 0)
        arch = float(building.get("arch_area") or 0)
        grnd = int(float(building.get("grnd_flr") or 0))
        ugrnd = int(float(building.get("ugrnd_flr") or 0))
    except Exception:
        return False
    return tot <= 0 and arch <= 0 and grnd <= 0 and ugrnd <= 0


def _refine_prop_kind_by_floors(prop_kind: str, building, pnu):
    """건축물대장 주용도가 '공동주택'·'업무시설'처럼 뭉뚱그려져 있을 때
    기타용도(useEtc/etc_purps) 및 층별 주용도(다세대주택/연립주택·오피스텔)로 유형을 세분한다.

    예) 사직동 99-36: 주용도 '공동주택' → 층별 주용도 다세대주택 5/6층 → '연립·다세대'
        신길동 90-28: 주용도 '공동주택' · 기타용도 '다세대주택' → '연립·다세대'
        사직동 112-4: 주용도 '업무시설' → 층별 주용도 오피스텔 8/12층 → '오피스텔'
    반환: (prop_kind, basis) — 세분했을 때만 basis가 채워진다.
    """
    if prop_kind not in ("아파트", "상업·업무", ""):
        return prop_kind, ""
    # 1) 건축물대장 기타용도(etc_purps)에 다세대·연립·오피스텔이 명시돼 있으면 최우선으로 세분
    etc_purps = ((building or {}).get("etc_purps") or "").strip()
    if etc_purps:
        ek = classify_main_purps(etc_purps)
        if prop_kind == "아파트" and ek in ("연립·다세대", "오피스텔"):
            return ek, f"건축물대장 기타용도({etc_purps}) 기준"
        if prop_kind in ("상업·업무", "") and ek in ("오피스텔", "연립·다세대"):
            return ek, f"건축물대장 기타용도({etc_purps}) 기준"
    # 2) 층별 주용도(로컬 사직동 → building.floor_uses → 전국 핀테이트 floors 캐시)
    uses = []
    if isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit():
        uses = [f.get("mainPurps") or "" for f in floors_for_pnu(pnu)]
    if not uses and building:
        uses = [u for u in (building.get("floor_uses") or []) if u]
    if not uses and isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit():
        detail = _fintate_parcel_detail(pnu)
        if detail:
            uses = [
                (f.get("use") or f.get("useEtc") or "")
                for f in (detail.get("floors") or [])
                if isinstance(f, dict)
            ]
    uses = [u for u in uses if u]
    if not uses:
        return prop_kind, ""
    cnt = collections.Counter()
    for u in uses:
        k = classify_main_purps(u)
        if k in ("아파트", "연립·다세대", "오피스텔", "상업·업무"):
            cnt[k] += 1
    if not cnt:
        return prop_kind, ""
    ranked = cnt.most_common()
    if len(ranked) > 1 and ranked[0][1] == ranked[1][1]:
        return prop_kind, ""  # 동률이면 주용도를 그대로 둔다
    top, n = ranked[0]
    if n / len(uses) <= 0.5:
        return prop_kind, ""
    if prop_kind == "아파트" and top not in ("연립·다세대", "오피스텔"):
        return prop_kind, ""
    if prop_kind in ("상업·업무", "") and top not in ("오피스텔", "연립·다세대"):
        return prop_kind, ""
    raw_top = collections.Counter(
        u for u in uses if classify_main_purps(u) == top
    ).most_common(1)[0][0]
    basis = f"건축물대장 층별 주용도({raw_top} {n}/{len(uses)}층) 기준"
    return top, basis


def _norm_name(s: str) -> str:
    return re.sub(r"\s+", "", s or "")


# ---------------------------------------------------------------------------
# 핀테이트(fintate.com) 건축물대장 — 국토교통부 건축물대장(표제부·층별현황) 원본 기반(무인증)
#   · 콘마켓 current-building 은 한 필지에 표제부(주건축물)가 여러 동이면 연면적을 합산하고
#     사용승인 연도를 뒤섞는다(온천동 1460-27: 원본 128.6㎡·1976-12-14 → 279.94㎡·1978년).
#   · 핀테이트 /api/v1/parcel/{PNU} 는 표제부별 buildings[] 와 층별 floors[] 를 원본 그대로 준다.
#     (표제부 사용승인일·건축면적·연면적·층수·구조·주용도, 층별 주용도·면적·구조)
#   · 과호출을 막기 위해 7일 캐시하고, 실패·429 응답은 None(→콘마켓 폴백)으로 넘긴다.
# ---------------------------------------------------------------------------
FINTATE_PARCEL_URL = "https://fintate.com/api/v1/parcel/"
FINTATE_BUILDING_TTL = 7 * 86400
FINTATE_BUILDING_SOURCE = "핀테이트 건축물대장 (국토교통부 건축물대장 원본)"
FINTATE_FLOOR_SOURCE = "핀테이트 건축물대장 층별현황 (국토교통부 건축물대장 원본)"
FINTATE_BUILDING_NOTE = (
    "핀테이트가 국토교통부 건축물대장 표제부·층별현황 원본을 필지별로 제공합니다. "
    "한 필지에 주건축물이 여러 동이면 가장 먼저 등록된(사용승인일이 가장 이른) 주건축물 기준입니다."
)
_FINTATE_BLD_KEYS = (
    "buildingName", "dongName", "roadAddress", "jibunAddress", "mainUse", "useEtc",
    "mainAnnex", "structure", "roof", "siteArea", "buildingArea", "totalFloorArea",
    "buildingCoverageRatio", "floorAreaRatio", "heightM", "groundFloors", "basementFloors",
    "householdCount", "parkingTotal", "approvalDate", "permitDate", "ledgerKind",
)
_FINTATE_FLR_KEYS = ("dongName", "name", "use", "useEtc", "areaM2", "structure")


def _fintate_parcel_detail(pnu):
    """19자리 PNU → 핀테이트 필지 상세(건축물대장 buildings·floors 포함, 7일 캐시).
    네트워크 실패·429·404 는 None(캐시 안 함). 건축물대장 필드가 없는 응답도 None."""
    if not (isinstance(pnu, str) and re.fullmatch(r"\d{19}", pnu or "")):
        return None
    key = f"fintate_parcel3:{pnu}"
    hit = _cache_read(key, FINTATE_BUILDING_TTL)
    if hit is not None:
        return hit or None
    try:
        r = requests.get(
            FINTATE_PARCEL_URL + pnu,
            headers={"User-Agent": "BibiMapExplorer/1.0", "Accept": "application/json"},
            timeout=3.0,
        )
        if r.status_code != 200:
            return None
        d = r.json()
    except Exception:
        return None
    if not isinstance(d, dict) or not isinstance(d.get("buildings"), list) or not isinstance(d.get("floors"), list):
        return None
    # 아파트 단지(52동) 원본이 185KB까지 커서 필요한 필드만 추려 캐시한다.
    slim = {
        "pnu": pnu,
        "land": {
            k: (d.get("land") or {}).get(k)
            for k in ("jibun", "jimok", "area", "zone1", "zone2", "useSituation", "roadSide", "officialPrice", "priceYear")
        } if isinstance(d.get("land"), dict) else {},
        "landUsePlan": [
            {k: x.get(k) for k in ("zoneCode", "zoneName", "conflict", "nationalPlanAct")}
            for x in (d.get("landUsePlan") or []) if isinstance(x, dict)
        ],
        "buildings": [
            {k: b.get(k) for k in _FINTATE_BLD_KEYS}
            for b in d.get("buildings") if isinstance(b, dict)
        ],
        "floors": [
            {k: f.get(k) for k in _FINTATE_FLR_KEYS}
            for f in d.get("floors") if isinstance(f, dict)
        ],
    }
    _cache_write(key, slim)
    return slim


def _fintate_ymd(v):
    s = re.sub(r"\D", "", str(v or ""))
    return s[:8] if len(s) >= 8 else ""


def _fintate_main_buildings(detail):
    blds = [b for b in ((detail or {}).get("buildings") or []) if isinstance(b, dict)]
    if not blds:
        return []
    mains = [b for b in blds if (b.get("mainAnnex") or "") != "부속건축물"]
    return mains or blds


def _fintate_pick_building(detail):
    """필지의 표제부 목록에서 대표 주건축물 1동을 고른다.
    국토부 표제부 조회는 등록번호 오름차순(= 먼저 등록된 건축물)을 먼저 주는데,
    핀테이트 buildings[] 는 사용승인일 내림차순이라, 주건축물 중 사용승인일이
    가장 이른 것(없으면 허가일, 그래도 같으면 먼저 온 것)을 고른다."""
    mains = _fintate_main_buildings(detail)
    if not mains:
        return None

    def _key(pair):
        idx, b = pair
        d = _fintate_ymd(b.get("approvalDate")) or _fintate_ymd(b.get("permitDate"))
        return (d or "99999999", idx)

    return sorted(enumerate(mains), key=_key)[0][1]


def _fintate_floor_gb_no(name):
    s = re.sub(r"\s+", "", name or "")
    if s.startswith("지"):
        m = re.search(r"(\d+)", s)
        return "지하", int(m.group(1)) if m else 1
    if "옥탑" in s or s.startswith("옥상"):
        m = re.search(r"(\d+)", s)
        return "옥탑", int(m.group(1)) if m else 0
    m = re.search(r"(\d+)", s)
    return ("지상", int(m.group(1))) if m else ("지상", 0)


def _fintate_floor_sort_key(f):
    gb, no = f.get("flrGb"), f.get("flrNo") or 0
    if gb == "지하":
        return (0, -no)
    if gb == "옥탑":
        return (2, no)
    return (1, no)


def _fintate_floor_tokens(b):
    tok = set()
    for k in ("useEtc", "mainUse"):
        tok |= {t for t in re.split(r"[^가-힣0-9]+", b.get(k) or "") if t}
    return tok


def _fintate_floor_score(b, rows):
    bt = _fintate_floor_tokens(b)
    ft = set()
    for f in rows:
        for k in ("useEtc", "use"):
            ft |= {t for t in re.split(r"[^가-힣0-9]+", f.get(k) or "") if t}
    score = 0
    for a in bt:
        for c in ft:
            if a == c:
                score += 3
            elif a in c or c in a:
                score += 1
    return score


def _fintate_levels_ok(b, rows):
    """고른 층 조합이 표제부 지상/지하 층수를 넘지 않는지(지하 0층 건물에 지하 행이 섞이지 않게)."""
    g = int(float(b.get("groundFloors") or 0))
    u = int(float(b.get("basementFloors") or 0))
    gmax = bmax = 0
    for f in rows:
        gb, no = _fintate_floor_gb_no(f.get("name"))
        if gb == "지하":
            bmax = max(bmax, no)
        elif gb == "지상":
            gmax = max(gmax, no)
    if g <= 0 and gmax > 0:
        return False
    if u <= 0 and bmax > 0:
        return False
    if gmax > g or bmax > u:
        return False
    if g > 0 and gmax == 0:
        return False
    if u > 0 and bmax == 0:
        return False
    return True


def _fintate_partition_floors(raw, b, tol=0.03):
    """층별개요는 필지 전체 건축물 행이 섞여 온다. 표제부 연면적과 정확히 합이 맞고
    표제부 층수에 맞는 행 조합을 찾아 고른 건축물의 층만 추린다."""
    target = round(float(b.get("totalFloorArea") or 0), 2)
    if target <= 0 or not raw or len(raw) > 20:
        return None
    areas = [round(float(f.get("areaM2") or 0), 2) for f in raw]
    need_levels = int(float(b.get("groundFloors") or 0)) + int(float(b.get("basementFloors") or 0))
    found = []
    chosen = []

    def dfs(start, s):
        if len(found) >= 60:
            return
        if chosen and abs(s - target) <= tol:
            rows = [raw[j] for j in chosen]
            if _fintate_levels_ok(b, rows):
                names = {_fintate_floor_gb_no(f.get("name")) for f in rows}
                found.append((abs(need_levels - len(names)) if need_levels else 0, list(chosen)))
            return
        if start >= len(raw) or s > target + tol:
            return
        for j in range(start, len(raw)):
            a = areas[j]
            if a <= 0 or s + a > target + tol:
                continue
            chosen.append(j)
            dfs(j + 1, s + a)
            chosen.pop()

    dfs(0, 0.0)
    if not found:
        return None
    found.sort(key=lambda x: (x[0], -_fintate_floor_score(b, [raw[j] for j in x[1]]), len(x[1])))
    return [raw[j] for j in found[0][1]]


def _fintate_floors(detail, picked=None):
    """핀테이트 floors[] → 건축물대장 층별현황 모양. picked 주건축물이 있으면 그 건물 층만 추린다."""
    raw = [f for f in ((detail or {}).get("floors") or []) if isinstance(f, dict)]
    if not raw:
        return []
    rows = raw
    if picked is not None:
        dong = (picked.get("dongName") or "").strip()
        if dong:
            same = [f for f in raw if (f.get("dongName") or "").strip() == dong]
            if same:
                rows = same
        elif len(_fintate_main_buildings(detail)) > 1:
            part = _fintate_partition_floors(raw, picked)
            if part:
                rows = part
    out = []
    for f in rows:
        name = (f.get("name") or "").strip()
        gb, no = _fintate_floor_gb_no(name)
        try:
            area = round(float(f.get("areaM2") or 0), 2)
        except Exception:
            area = 0.0
        default_nm = (f"{no}층" if gb == "지상" and no else ("지" + str(no) if gb == "지하" else ""))
        out.append({
            "flrGb": gb,
            "flrNoNm": name or default_nm,
            "flrNo": no,
            "mainPurps": f.get("use") or "",
            "etcPurps": f.get("useEtc") or "",
            "strct": f.get("structure") or (picked or {}).get("structure") or "",
            "area": area,
        })
    out.sort(key=_fintate_floor_sort_key)
    return out


def _fintate_building_to_fields(detail, pnu, query="", resolved_addr=""):
    """핀테이트 필지 상세 → 로컬 건축물대장 building dict와 같은 모양(대표 주건축물 1동)."""
    b = _fintate_pick_building(detail)
    if not b:
        return None
    apr = _fintate_ymd(b.get("approvalDate"))

    def _num(v):
        try:
            return float(v or 0)
        except Exception:
            return 0.0

    floors = _fintate_floors(detail, b)
    floor_uses = []
    for f in floors:
        u = f.get("mainPurps") or ""
        if u and u not in floor_uses:
            floor_uses.append(u)
    jibun = b.get("jibunAddress") or ""
    return {
        "plat_plc": jibun or (resolved_addr or query or ""),
        "new_plat_plc": b.get("roadAddress") or "",
        "jibun_key": extract_jibun(jibun) or _jibun_from_pnu(pnu),
        "bld_nm": (b.get("buildingName") or "").strip(),
        "main_purps": b.get("mainUse") or "",
        "etc_purps": b.get("useEtc") or "",
        "strct": b.get("structure") or "",
        "plat_area": round(_num(b.get("siteArea")), 2),
        "arch_area": round(_num(b.get("buildingArea")), 2),
        "tot_area": round(_num(b.get("totalFloorArea")), 2),
        "bc_rat": round(_num(b.get("buildingCoverageRatio")), 2),
        "vl_rat": round(_num(b.get("floorAreaRatio")), 2),
        "grnd_flr": int(_num(b.get("groundFloors"))),
        "ugrnd_flr": int(_num(b.get("basementFloors"))),
        "hhld_cnt": int(_num(b.get("householdCount"))),
        "parking_cnt": int(_num(b.get("parkingTotal"))),
        "approval_year": int(apr[:4]) if len(apr) == 8 else None,
        "use_apr_day": apr,
        "floor_uses": floor_uses,
        "dong_name": b.get("dongName") or "",
        "source": FINTATE_BUILDING_SOURCE,
    }


def _fintate_building_note(detail):
    mains = _fintate_main_buildings(detail)
    if len(mains) > 1:
        return (
            FINTATE_BUILDING_NOTE
            + f" 이 필지에는 주건축물이 {len(mains)}동 있어, 그중 사용승인일이 가장 이른 1동 기준으로 표시합니다."
        )
    return FINTATE_BUILDING_NOTE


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
    hit = _cache_read(key, PERMIT_HISTORY_TTL)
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
        _cache_write(key, out)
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
    _cache_write(key, out)
    return out


CM_BUILDING_URL = "https://www.conmarket.net/api/recommendations/lots/current-building"
CM_BUILDING_TTL = 24 * 3600
CM_BUILDING_SOURCE = "콘마켓 건축물 요약 (공적 대장과 차이 가능)"
CM_BUILDING_NOTE = (
    "콘마켓 공개 API의 건축물 요약입니다. 국토교통부 건축물대장 원본과 면적·사용승인 연도·주차대수 등이 "
    "다를 수 있으니 참고로만 보세요. 사직동·평산동 등 색인된 지역은 국토부 건축물대장을 우선 씁니다."
)


def _cm_current_building(pnu, timeout=3.0):
    """전국 폴백: 콘마켓 current-building(무인증)으로 건축물 요약·층별 정보를 받아 온다(24시간 캐시).
    로컬(국토부 건축물대장) 색인이 없는 필지에만 쓴다. 네트워크 실패는 None(캐시 안 함)."""
    if not (isinstance(pnu, str) and re.fullmatch(r"\d{19}", pnu or "")):
        return None
    key = f"cm_building:{pnu}"
    hit = _cache_read(key, CM_BUILDING_TTL)
    if hit is not None:
        return hit if hit else None
    try:
        r = requests.get(
            CM_BUILDING_URL, params={"pnu": pnu},
            headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"}, timeout=timeout,
        )
        if r.status_code != 200:
            return None
        d = r.json()
    except Exception:
        return None
    if not isinstance(d, dict) or not (d.get("main_use_nm") or d.get("floors")):
        _cache_write(key, {})
        return None
    _cache_write(key, d)
    return d


def _cm_building_to_fields(d, pnu, query="", resolved_addr=""):
    """콘마켓 current-building 응답 → 로컬 건축물대장 building dict와 같은 모양으로 정규화."""
    d = d or {}
    try:
        area = float(d.get("total_floor_area") or 0)
    except Exception:
        area = 0.0
    try:
        up = int(d.get("up_floor_num") or 0)
        down = int(d.get("down_floor_num") or 0)
    except Exception:
        up, down = 0, 0
    loc = resolved_addr or query or ""
    jibun = extract_jibun(query) or extract_jibun(resolved_addr) or ""
    return {
        "plat_plc": f"{loc}번지" if loc and not loc.endswith("번지") else loc,
        "new_plat_plc": "",
        "jibun_key": jibun,
        "bld_nm": "",
        "main_purps": d.get("main_use_nm") or "",
        "etc_purps": d.get("etc_use_nm") or "",
        "strct": d.get("structure_nm") or "",
        "plat_area": 0.0,
        "arch_area": 0.0,
        "tot_area": round(area, 2) if area else 0.0,
        "bc_rat": 0.0,
        "vl_rat": 0.0,
        "grnd_flr": up,
        "ugrnd_flr": down,
        "hhld_cnt": int(d.get("total_house_cnt") or 0),
        "parking_cnt": int(d.get("total_parking_cnt") or 0),
        "approval_year": int(d.get("approval_year") or 0) or None,
        "use_apr_day": "",
        "floor_uses": [f.get("use_nm") or "" for f in (d.get("floors") or []) if f.get("use_nm")],
        "source": CM_BUILDING_SOURCE,
    }


def _cm_floors(d):
    """콘마켓 current-building.floors[] → 건축물대장 층별현황 모양(flrGb/flrNoNm/flrNo/mainPurps/strct/area)."""
    out = []
    for f in (d or {}).get("floors") or []:
        try:
            fl = int(f.get("floor"))
        except Exception:
            continue
        try:
            area = float(f.get("area") or 0)
        except Exception:
            area = 0.0
        if fl > 0:
            gb, no, nm = "지상", fl, f"{fl}층"
        elif fl < 0:
            gb, no, nm = "지하", abs(fl), f"지{abs(fl)}"
        else:
            continue
        out.append({
            "flrGb": gb,
            "flrNoNm": nm,
            "flrNo": no,
            "mainPurps": f.get("use_nm") or (d or {}).get("main_use_nm") or "",
            "etcPurps": "",
            "strct": (d or {}).get("structure_nm") or "",
            "area": round(area, 2) if area else 0.0,
        })
    out.sort(key=lambda x: (0 if x["flrGb"] == "지하" else 1, -x["flrNo"] if x["flrGb"] == "지하" else x["flrNo"]))
    return out


def find_building(query: str, resolved_addr: str):
    pub = load_public()
    blds = pub.get("buildings", [])
    umd = extract_umd(query) or extract_umd(resolved_addr)
    if umd:
        scoped_blds = [b for b in blds if umd in (b.get("plat_plc") or "") or umd in (b.get("new_plat_plc") or "")]
    else:
        scoped_blds = blds

    jkey = extract_jibun(query) or extract_jibun(resolved_addr)
    building = None
    if jkey:
        matches = [b for b in scoped_blds if b.get("jibun_key") == jkey]
        if matches:
            matches.sort(key=lambda x: x.get("tot_area") or 0, reverse=True)
            building = matches[0]

    if not building:
        clean_q = re.sub(r"부산광역시|경상남도|양산시|동래구|[가-힣0-9]+(?:동|읍|면)", "", query or "").strip()
        if clean_q and len(clean_q) >= 2 and not re.fullmatch(r"[\d\-]+", clean_q):
            matches = [
                b for b in scoped_blds
                if clean_q in (b.get("bld_nm") or "")
                or clean_q in (b.get("new_plat_plc") or "")
                or clean_q in (b.get("plat_plc") or "")
            ]
            if matches:
                matches.sort(key=lambda x: x.get("tot_area") or 0, reverse=True)
                building = matches[0]
    return building


def trade_context(umd, jkey, names, building=None, hint_kind="", min_name_len=3):
    """선택 필지의 실거래(최근 20건)·인근 참고 거래(3건)·유사거래(유형 일치)·물건 유형을 모은다."""
    payload = _trade_payload()
    trds = payload.get("trades") or []
    meta = payload.get("meta") or {}
    umd = umd or (extract_umd(building.get("plat_plc") or "") if building else "") or "사직동"
    umd_trades = [t for t in trds if t.get("umd_nm") == umd]

    jibun_hits = [t for t in umd_trades if jkey and t.get("jibun") == jkey] if jkey else []
    name_hits = []
    if not jibun_hits:
        for nm in (names or []):
            nk = _norm_name(nm)
            if len(nk) >= min_name_len and not re.fullmatch(r"[\d\-]+", nk):
                hits = [t for t in umd_trades if nk in _norm_name(t.get("name"))]
                if hits:
                    name_hits = hits
                    break
    base_exact = jibun_hits or name_hits

    prop_kind = classify_main_purps((building or {}).get("main_purps") or "")
    if not prop_kind and base_exact:
        kinds = {t.get("kind") for t in base_exact if t.get("kind")}
        if len(kinds) == 1:
            prop_kind = next(iter(kinds))
    if not prop_kind and building and "아파트" in ((building.get("bld_nm") or "")):
        prop_kind = "아파트"
    if not prop_kind and hint_kind:
        prop_kind = hint_kind

    exact_trades = base_exact
    if prop_kind:
        exact_trades = [t for t in exact_trades if t.get("kind") == prop_kind]
    all_exact_trades = exact_trades
    exact_trades = exact_trades[:20]

    def _sig(t):
        return (
            t.get("deal_ym"), t.get("deal_day"), t.get("deal_amount"),
            t.get("area"), t.get("floor"), t.get("jibun"), t.get("name"), t.get("kind"),
        )

    exact_sigs = {_sig(t) for t in exact_trades}
    pool = [t for t in umd_trades if (not prop_kind or t.get("kind") == prop_kind)]
    nearby = []
    for t in pool:
        if _sig(t) in exact_sigs:
            continue
        nearby.append(t)
        if len(nearby) >= 3:
            break

    if prop_kind == "상업·업무":
        similar_db = pool[:20]
    elif prop_kind == "아파트":
        similar_db = pool[:10]
    else:
        similar_db = umd_trades[:10]

    yms = sorted({t.get("deal_ym") for t in umd_trades if t.get("deal_ym")})
    first_ym = yms[0] if yms else ""
    last_ym = yms[-1] if yms else ""
    if len(first_ym) == 6 and len(last_ym) == 6:
        period_text = f"{first_ym[:4]}.{first_ym[4:6]}~{last_ym[:4]}.{last_ym[4:6]}"
        years = int(last_ym[:4]) - int(first_ym[:4]) + 1
    else:
        period_text = ""
        years = 0

    trades_meta = {
        "source": "국토교통부 실거래가",
        "kind_label": "아파트·상업·업무",
        "first_ym": first_ym,
        "last_ym": last_ym,
        "first_year": first_ym[:4] if first_ym else "",
        "last_year": last_ym[:4] if last_ym else "",
        "years": years,
        "period_text": period_text,
        "umd": umd,
        "dong_total": len(umd_trades),
        "dong_kind_total": len(pool),
        "prop_kind": prop_kind,
        "excluded_cancelled": meta.get("excluded_cancelled"),
        "db_first_ym": str(meta.get("first_ym") or ""),
        "db_last_ym": str(meta.get("last_ym") or ""),
    }
    return {
        "building": building,
        "umd": umd,
        "jibun": jkey or "",
        "prop_kind": prop_kind,
        "exact_trades": exact_trades,
        "all_exact_trades": all_exact_trades,
        "nearby_trades": nearby,
        "similar_db": similar_db,
        "trades_meta": trades_meta,
    }


# ---------------------------------------------------------------------------
# 주소 → 좌표(지오코딩)
# Pickle 앱 안에서는 `maps` CLI를 쓰지만 Render 같은 일반 서버에는 없다.
# 시도 순서: maps CLI(있으면) → Kakao Local(선택 키) → VWorld(선택 키)
#            → 사직동 내장 지번좌표(무키, index.html의 JIBUN_POINTS)
# ---------------------------------------------------------------------------
KAKAO_REST_API_KEY = (os.environ.get("KAKAO_REST_API_KEY") or "").strip()
VWORLD_API_KEY = (os.environ.get("VWORLD_API_KEY") or "").strip()
_SAJIK_POINTS = None
_SAJIK_DONGS = ("사직동", "사직1동", "사직2동", "사직3동")


def _kakao_address_candidates(query: str, limit: int = 5):
    """Kakao Local 주소검색(지번·도로명). KAKAO_REST_API_KEY가 있을 때만."""
    if not KAKAO_REST_API_KEY:
        return []
    try:
        r = requests.get(
            "https://dapi.kakao.com/v2/local/search/address.json",
            params={"query": query, "size": max(1, min(limit, 15))},
            headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}"},
            timeout=5,
        )
        if r.status_code != 200:
            return []
        docs = r.json().get("documents") or []
    except Exception:
        return []
    out = []
    for d in docs:
        try:
            lat = round(float(d.get("y")), 6)
            lng = round(float(d.get("x")), 6)
        except Exception:
            continue
        addr = d.get("address_name") or query
        out.append({
            "name": query,
            "address": addr,
            "lat": lat,
            "lng": lng,
            "maps_url": f"https://maps.google.com/?q={lat},{lng}",
            "naver_url": f"https://map.naver.com/p/search/{urllib.parse.quote(addr)}",
            "source": "Kakao Map",
            "category": d.get("address_type") or "",
        })
    return out


def _kakao_reverse_jibun(lat, lng):
    """좌표 → 지번 주소·PNU 역지오코딩(Kakao Local coord2address). 키가 없으면 None."""
    if not KAKAO_REST_API_KEY:
        return None
    try:
        r = requests.get(
            "https://dapi.kakao.com/v2/local/geo/coord2address.json",
            params={"x": lng, "y": lat, "input_coord": "WGS84"},
            headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}"},
            timeout=5,
        )
        if r.status_code != 200:
            return None
        docs = r.json().get("documents") or []
    except Exception:
        return None
    for d in docs:
        addr = d.get("address") or {}
        jibun = (addr.get("address_name") or "").strip()
        if not jibun:
            continue
        bcode = str(addr.get("b_code") or "").strip()
        pnu = ""
        m = re.search(r"(?:동|읍|면|리)\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", jibun)
        if bcode.isdigit() and len(bcode) == 10 and m:
            bun = m.group(2).zfill(4)
            ji = (m.group(3) or "0").zfill(4)
            gbn = "2" if m.group(1) else "1"
            pnu = f"{bcode}{gbn}{bun}{ji}"
        road = ((d.get("road_address") or {}).get("address_name") or "").strip()
        return {"jibun": jibun, "road": road, "pnu": pnu, "source": "Kakao Map"}
    return None


def _is_road_name_address(text):
    """'서울 마포구 와우산로7길 18'처럼 도로명(로·길 + 번호) 주소인지."""
    return bool(re.search(r"[가-힣0-9]+(?:로|길)\s*\d{1,5}(?:-\d{1,5})?", text or ""))


def _kakao_keyword_candidates(query: str, limit: int = 5):
    """Kakao Local 키워드(장소)검색. KAKAO_REST_API_KEY가 있을 때만."""
    if not KAKAO_REST_API_KEY:
        return []
    try:
        r = requests.get(
            "https://dapi.kakao.com/v2/local/search/keyword.json",
            params={"query": query, "size": max(1, min(limit, 15))},
            headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}"},
            timeout=5,
        )
        if r.status_code != 200:
            return []
        docs = r.json().get("documents") or []
    except Exception:
        return []
    out = []
    for d in docs:
        try:
            lat = round(float(d.get("y")), 6)
            lng = round(float(d.get("x")), 6)
        except Exception:
            continue
        addr = d.get("address_name") or d.get("road_address_name") or query
        out.append({
            "name": d.get("place_name") or query,
            "address": addr,
            "lat": lat,
            "lng": lng,
            "maps_url": d.get("place_url") or f"https://maps.google.com/?q={lat},{lng}",
            "naver_url": f"https://map.naver.com/p/search/{urllib.parse.quote(d.get('place_name') or addr)}",
            "source": "Kakao Map",
            "category": d.get("category_name") or "",
        })
    return out


# [2026.12.27.2] 확인·설명서 ⑤ 입지조건 · ⑦ 비선호시설(1km) 자동 조회 — 카카오 Local REST.
#   · 카카오 REST 키는 Cloudtype 환경변수에만 있고 HTML/JS에 노출하지 않는다.
#   · 같은 좌표는 30일 캐시해 확인·설명서를 다시 열 때마다 외부 API를 호출하지 않는다.
def _kakao_place_search(query=None, category=None, lat=None, lng=None, radius=1000, size=5, sort="distance"):
    """카카오 Local 키워드/카테고리 반경 검색 → 이름·거리·주소만 정리해 반환."""
    if not KAKAO_REST_API_KEY:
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
        r = requests.get(url, params=params, headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}"}, timeout=4.5)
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
    if not KAKAO_REST_API_KEY:
        return {
            "ok": False, "available": False, "source": "Kakao Local",
            "error": "카카오 REST API 키가 설정되지 않아 입지조건을 자동 조회하지 못했습니다.",
            "texts": {},
        }
    ck = f"legal_place:v1:{round(lat_f, 5)}:{round(lng_f, 5)}"
    hit = _cache_read(ck, 30 * 86400)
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
    _cache_write(ck, out)
    return out


def _vworld_geocode(query: str, address_type: str = "PARCEL"):
    """VWorld 주소좌표 API(PARCEL=지번, ROAD=도로명). VWORLD_API_KEY가 있을 때만."""
    if not VWORLD_API_KEY:
        return None
    try:
        r = requests.get(
            "https://api.vworld.kr/req/address",
            params={
                "service": "address",
                "request": "getcoord",
                "version": "2.0",
                "crs": "epsg:4326",
                "type": address_type,
                "address": query,
                "key": VWORLD_API_KEY,
                "format": "json",
                "errorformat": "json",
            },
            timeout=5,
        )
        d = r.json()
        resp = d.get("response") or {}
        if resp.get("status") != "OK":
            return None
        pt = (resp.get("result") or {}).get("point") or {}
        lat = round(float(pt.get("y")), 6)
        lng = round(float(pt.get("x")), 6)
    except Exception:
        return None
    refined = resp.get("refined") or {}
    addr = refined.get("text") or query
    return {"address": addr, "lat": lat, "lng": lng, "source": "VWorld"}


def _sajik_static_point(jibun: str):
    """사직동 지번의 내장 좌표(무키). index.html의 JIBUN_POINTS(상가정보 좌표 기반 861개)를 읽는다."""
    global _SAJIK_POINTS
    if _SAJIK_POINTS is None:
        _SAJIK_POINTS = {}
        try:
            with open(os.path.join(BASE_DIR, "index.html"), "r", encoding="utf-8") as f:
                txt = f.read()
            m = re.search(r"const\s+JIBUN_POINTS\s*=\s*(\[\[.*?\]\]);", txt, re.S)
            if m:
                for row in json.loads(m.group(1)):
                    _SAJIK_POINTS[_jibun_key(row[0])] = (float(row[1]), float(row[2]))
        except Exception:
            pass
    return _SAJIK_POINTS.get(_jibun_key(jibun))


def _sajik_static_candidate(query: str):
    """'사직동 98-8' 같은 사직동 지번 질의를 내장 좌표로 후보로 만든다. 무키 폴백."""
    dong = extract_umd(query)
    if dong not in _SAJIK_DONGS:
        return None
    jkey = extract_jibun(query)
    if not jkey:
        return None
    pt = _sajik_static_point(jkey)
    if not pt:
        return None
    lat, lng = round(pt[0], 6), round(pt[1], 6)
    addr = f"부산광역시 동래구 사직동 {jkey}"
    return {
        "name": jkey,
        "address": addr,
        "lat": lat,
        "lng": lng,
        "maps_url": f"https://maps.google.com/?q={lat},{lng}",
        "naver_url": f"https://map.naver.com/p/search/{urllib.parse.quote(addr)}",
        "source": "사직동 내장 지번좌표",
        "category": "",
    }


_SAJIK_ROAD_INDEX = None


def _sajik_road_candidate(query: str):
    """'사직로 13' 같은 사직동 도로명주소를 건축물대장(new_plat_plc)으로 지번에 연결하고 내장 좌표로 후보를 만든다."""
    global _SAJIK_ROAD_INDEX
    q = re.sub(r"\s+", " ", (query or "").strip())
    m = re.search(r"([가-힣0-9]+(?:로|길))\s*(\d{1,5}(?:-\d{1,5})?)", q)
    if not m:
        return None
    dong = extract_umd(q)
    if dong and dong not in _SAJIK_DONGS:
        return None
    road = f"{m.group(1)}{m.group(2)}"
    if _SAJIK_ROAD_INDEX is None:
        _SAJIK_ROAD_INDEX = {}
        try:
            for b in load_public().get("buildings") or []:
                road_addr = (b.get("new_plat_plc") or "").strip()
                jk = (b.get("jibun_key") or "").strip()
                if not road_addr or not jk:
                    continue
                mm = re.search(r"([가-힣0-9]+(?:로|길))\s*(\d{1,5}(?:-\d{1,5})?)", road_addr)
                if mm:
                    _SAJIK_ROAD_INDEX.setdefault(f"{mm.group(1)}{mm.group(2)}", jk)
        except Exception:
            pass
    jk = _SAJIK_ROAD_INDEX.get(road)
    if not jk:
        return None
    pt = _sajik_static_point(jk)
    if not pt:
        return None
    lat, lng = round(pt[0], 6), round(pt[1], 6)
    addr = f"부산광역시 동래구 사직동 {jk}"
    return {
        "name": road,
        "address": addr,
        "lat": lat,
        "lng": lng,
        "maps_url": f"https://maps.google.com/?q={lat},{lng}",
        "naver_url": f"https://map.naver.com/p/search/{urllib.parse.quote(query)}",
        "source": "사직동 내장 지번좌표(도로명 연결)",
        "category": "",
    }


def _fetch_maps_candidates(search_q: str, limit: int = 5):
    out = []
    try:
        if shutil.which("maps"):
            proc = subprocess.run(
                ["maps", "places", search_q, "--country", "KR", "--language", "ko", "--limit", str(limit)],
                capture_output=True,
                text=True,
                timeout=6,
            )
            if proc.returncode == 0 and proc.stdout:
                data = json.loads(proc.stdout)
                for p in data.get("data", {}).get("places", []):
                    addr = p.get("address") or search_q
                    out.append({
                        "name": p.get("name") or search_q,
                        "address": addr,
                        "lat": round(float(p["latitude"]), 6),
                        "lng": round(float(p["longitude"]), 6),
                        "maps_url": p.get("maps_url") or "",
                        "naver_url": f"https://map.naver.com/p/search/{urllib.parse.quote(addr)}",
                        "source": p.get("source") or "Maps",
                        "category": p.get("category") or "",
                    })
    except Exception:
        pass
    if not out:
        # Render처럼 maps CLI가 없는 서버: Kakao Local 키워드검색(키가 있을 때)으로 대신한다.
        out = _kakao_keyword_candidates(search_q, limit)
    return out


_SIDO_SHORT_FULL = {
    "서울": "서울특별시", "부산": "부산광역시", "대구": "대구광역시", "인천": "인천광역시",
    "광주": "광주광역시", "대전": "대전광역시", "울산": "울산광역시", "세종": "세종특별자치시",
    "경기": "경기도", "강원": "강원특별자치도", "충북": "충청북도", "충남": "충청남도",
    "전북": "전북특별자치도", "전남": "전라남도", "경북": "경상북도", "경남": "경상남도",
    "제주": "제주특별자치도",
}


def _normalize_lookup_query(q: str) -> str:
    """'평산동678-3', '양산시평산동 678-3'처럼 붙어 있는 동·지번·시군구 사이를 띄운다."""
    s = re.sub(r"\s+", " ", (q or "").strip())
    if not s:
        return ""
    s = re.sub(r"((?:동|읍|면|리))\s*(산?\s*\d{1,4}(?:-\d{1,4})?)", r"\1 \2", s)
    s = re.sub(r"((?:시|군|구))([가-힣]+(?:동|읍|면|리))", r"\1 \2", s)
    return s.strip()


def _jibun_key(v: str) -> str:
    """'678-3' / '678-03' / '678' → 비교용 '678-3' / '678-0'."""
    m = re.search(r"산?\s*(\d{1,4})(?:-(\d{1,4}))?", str(v or ""))
    if not m:
        return ""
    bun = str(int(m.group(1)))
    ji = str(int(m.group(2))) if m.group(2) else "0"
    return f"{bun}-{ji}"


def _addr_matches_jibun_query(addr: str, q: str) -> bool:
    """지오코딩·장소검색 주소가 질의의 동·지번(과 시/군/구·도)과 일치하는지 검증한다."""
    if not addr:
        return False
    a = re.sub(r"\s+", "", addr)
    dong = extract_umd(q)
    jkey = extract_jibun(q)
    if dong and dong not in a:
        return False
    if jkey:
        m = re.search(r"(?:동|읍|면|리)산?(\d{1,4}(?:-\d{1,4})?)", a)
        if not m or _jibun_key(m.group(1)) != _jibun_key(jkey):
            return False
    for tok in re.split(r"\s+", re.sub(r"산?\d{1,4}(?:-\d{1,4})?", " ", q or "")):
        tok = tok.strip()
        if not tok or tok == dong:
            continue
        is_region = tok in _SIDO_SHORT_FULL or tok in _SIDO_SHORT_FULL.values() or (
            len(tok) >= 2 and tok[-1] in "시군구도"
        )
        if not is_region:
            continue
        cands = [tok]
        if tok in _SIDO_SHORT_FULL:
            cands.append(_SIDO_SHORT_FULL[tok])
        for short, full in _SIDO_SHORT_FULL.items():
            if tok == full:
                cands.append(short)
        if tok[-1] in "시군구" and len(tok) >= 3:
            cands.append(tok[:-1])
        if not any(c and c in a for c in cands):
            return False
    return True


def _maps_geocode_kr(search_q: str):
    """주소·지번 → 좌표. maps CLI(있으면) → Kakao Local 주소검색 → VWorld 순으로 시도한다."""
    if shutil.which("maps"):
        try:
            proc = subprocess.run(
                ["maps", "geocode", search_q, "--country", "KR"],
                capture_output=True,
                text=True,
                timeout=6,
            )
            if proc.returncode == 0 and proc.stdout:
                data = json.loads(proc.stdout)
                g = data.get("data", {})
                if g.get("latitude") and g.get("longitude"):
                    return {
                        "address": g.get("address") or search_q,
                        "lat": round(float(g["latitude"]), 6),
                        "lng": round(float(g["longitude"]), 6),
                        "source": g.get("source") or "Geocode",
                    }
        except Exception:
            pass
    # Kakao Local 주소검색 (KAKAO_REST_API_KEY가 있을 때)
    for cand in _kakao_address_candidates(search_q, limit=1):
        return {"address": cand["address"], "lat": cand["lat"], "lng": cand["lng"], "source": cand["source"]}
    # VWorld 주소좌표 (VWORLD_API_KEY가 있을 때): 지번 → 도로명 순서
    for tp in ("PARCEL", "ROAD"):
        g = _vworld_geocode(search_q, tp)
        if g:
            return g
    return None


def _geocode_candidate(g, q: str, jkey: str = ""):
    addr = g["address"]
    return {
        "name": jkey or q,
        "address": addr,
        "lat": g["lat"],
        "lng": g["lng"],
        "maps_url": f"https://maps.google.com/?q={g['lat']},{g['lng']}",
        "naver_url": f"https://map.naver.com/p/search/{urllib.parse.quote(addr)}",
        "source": g["source"],
        "category": "",
    }


def run_maps_lookup(query: str):
    q = _normalize_lookup_query(query)
    if not q:
        return []
    dong = extract_umd(q)
    jkey = extract_jibun(q)
    is_jibun_query = bool(dong and jkey)

    # 잘못 캐싱된 이전 결과(ko2:)를 재사용하지 않도록 버전을 올린다.
    cache_key = f"ko3:{q}"
    conn = get_db()
    row = conn.execute("SELECT payload FROM geocode_cache WHERE query = ?", (cache_key,)).fetchone()
    if row:
        conn.close()
        return json.loads(row[0])

    candidates = []
    if is_jibun_query:
        # 지번 질의는 지오코딩(Kakao Map)을 1순위로 쓰고, 반환 주소가 요청한 동·지번과 맞는지 검증한다.
        # Google 장소검색은 동명이동(양산/경산 평산동)이나 번지 축약(678-3→678)을 잘못 집을 수 있어 보완용으로만 쓴다.
        tried = [q]
        if not re.search(r"[가-힣]+(?:시|군|구|도)", q) and not any(
            t in _SIDO_SHORT_FULL for t in q.split()
        ):
            tried += [f"{p} {q}" for p in ("양산시", "부산광역시")]
        for tq in tried:
            g = _maps_geocode_kr(tq)
            if g and _addr_matches_jibun_query(g["address"], q):
                candidates.append(_geocode_candidate(g, q, jkey))
                break
        if not candidates:
            # Render처럼 외부 지오코더(maps CLI·키)가 없을 때: 사직동 지번은 내장 좌표표로 좌표를 얻는다.
            sc = _sajik_static_candidate(q)
            if sc and _addr_matches_jibun_query(sc["address"], q):
                candidates.append(sc)
        if not candidates:
            place_cands = _fetch_maps_candidates(q, limit=5)
            matched = [c for c in place_cands if _addr_matches_jibun_query(c.get("address") or "", q)]
            if matched:
                candidates.extend(matched)
            else:
                # '사직동 98-8 순진한칼국수'처럼 지번에 상호·건물명이 덧붙은 질의만 장소검색 결과를 허용한다.
                extra_tok = [
                    tok for tok in re.split(r"\s+", re.sub(r"산?\d{1,4}(?:-\d{1,4})?", " ", q))
                    if len(tok) >= 2 and tok != dong
                    and tok not in _SIDO_SHORT_FULL and tok not in _SIDO_SHORT_FULL.values()
                    and tok[-1] not in "시군구도"
                ]
                if extra_tok and place_cands:
                    candidates.extend(place_cands[:1])
    else:
        has_area = bool(re.search(r"[가-힣]+(?:시|군|구|동|읍|면|리|로|길)", q))
        has_city = bool(re.search(r"[가-힣]+(?:시|군|구|도)", q))
        search_q = q if has_area else f"부산광역시 동래구 사직동 {q}"
        candidates = _fetch_maps_candidates(search_q, limit=5)

        # 동/읍/면 이름만 있고 시·군이 없는 경우(예: "평산동") 다른 지역 동명이동 후보도 함께 보여 준다.
        if has_area and not has_city:
            for prefix in ("양산시 ", "부산광역시 "):
                extra = _fetch_maps_candidates(prefix + q, limit=2)
                for item in extra:
                    if not any(
                        abs(c["lat"] - item["lat"]) < 0.0005 and abs(c["lng"] - item["lng"]) < 0.0005
                        for c in candidates
                    ):
                        candidates.append(item)

        if not candidates:
            g = _maps_geocode_kr(search_q)
            if g:
                candidates.append(_geocode_candidate(g, q, jkey))
        if not candidates:
            # Render처럼 외부 지오코더(maps CLI·키)가 없을 때: 사직동 도로명주소는 건축물대장으로 지번을 찾아 내장 좌표를 쓴다.
            rc = _sajik_road_candidate(q)
            if rc:
                candidates.append(rc)

    if candidates:
        conn.execute(
            "INSERT OR REPLACE INTO geocode_cache (query, payload) VALUES (?, ?)",
            (cache_key, json.dumps(candidates[:5], ensure_ascii=False)),
        )
        conn.commit()
    conn.close()
    return candidates[:5]


@app.get("/")
def root_page():
    addr = (request.args.get("addr") or "").strip()
    if addr:
        return redirect("/map?addr=" + urllib.parse.quote(addr))
    return send_from_directory(BASE_DIR, "manager.html")


@app.get("/map")
@app.get("/index.html")
def index_page():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/tiles/<path:filename>")
def tile_file(filename):
    return send_from_directory(os.path.join(BASE_DIR, "tiles"), filename)


# ── 다국어(i18n) 정적 파일: 공용 스크립트 + 언어별 번역 사전 ──────────────────────
@app.get("/i18n.js")
def i18n_script():
    resp = make_response(send_from_directory(BASE_DIR, "i18n.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/locales/<path:name>")
def locale_file(name):
    # locales 폴더의 ko.json·en.json·zh.json·ja.json 같은 안전한 파일명만 허용
    if not re.fullmatch(r"[a-z]{2,5}\.json", name or ""):
        return Response("not found", status=404, mimetype="text/plain")
    locales_dir = os.path.join(BASE_DIR, "locales")
    if not os.path.isfile(os.path.join(locales_dir, name)):
        return Response("not found", status=404, mimetype="text/plain")
    resp = make_response(send_from_directory(locales_dir, name, mimetype="application/json"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/healthz")
def healthz():
    return jsonify(ok=True)


@app.get("/favicon.ico")
def favicon():
    return Response(status=204)


@app.get("/api/load")
def load():
    return jsonify(ok=True, has_public_api_key=True)


@app.get("/api/config")
def api_config():
    """프론트엔드 런타임 설정. KAKAO_JS_KEY는 요청마다 환경변수에서 읽는다(하드코딩 금지)."""
    resp = jsonify(kakaoJsKey=(os.environ.get("KAKAO_JS_KEY") or "").strip())
    resp.headers["Cache-Control"] = "no-store"
    return resp


@app.get("/api/stores")
def store_list():
    pnu = re.sub(r"\D", "", request.args.get("pnu") or "")
    q = (request.args.get("q") or "").strip()
    if len(pnu) != 19:
        pnu = q if re.fullmatch(r"\d{19}", q or "") else (pnu_from_query(q) or "")
    if len(pnu) != 19:
        return jsonify(ok=False, error="PNU(19자리) 또는 지번(q)이 필요합니다."), 400
    data = _store_payload()
    stores = stores_for_pnu(pnu)
    return jsonify(
        ok=True,
        pnu=pnu,
        count=len(stores),
        stdr_ym=data.get("stdrYm"),
        source=data.get("source") or "소상공인시장진흥공단 상가(상권)정보",
        stores=stores,
    )


@app.get("/api/floors")
def floor_list():
    pnu = re.sub(r"\D", "", request.args.get("pnu") or "")
    q = (request.args.get("q") or "").strip()
    if len(pnu) != 19:
        pnu = q if re.fullmatch(r"\d{19}", q or "") else (pnu_from_query(q) or "")
    if len(pnu) != 19:
        return jsonify(ok=False, error="PNU(19자리) 또는 지번(q)이 필요합니다."), 400
    data = _floor_payload()
    floors = floors_for_pnu(pnu)
    source = data.get("source") or "국토교통부 건축HUB 건축물대장 층별현황"
    fetched = data.get("fetched")
    if not floors:
        ft = _fintate_parcel_detail(pnu)
        if ft is not None:
            floors = _fintate_floors(ft, _fintate_pick_building(ft))
            if floors:
                source = FINTATE_FLOOR_SOURCE
                fetched = ""
        if not floors and ft is None:
            cm = _cm_current_building(pnu)
            if cm:
                floors = _cm_floors(cm)
                if floors:
                    source = CM_BUILDING_SOURCE
                    fetched = ""
    return jsonify(
        ok=True,
        pnu=pnu,
        count=len(floors),
        fetched=fetched,
        source=source,
        floors=floors,
    )


@app.get("/api/trades")
def search_trades():
    q = (request.args.get("q") or "").strip()
    trds = _trade_payload().get("trades") or []
    if q:
        tokens = [t for t in q.split() if t]
        matched = [
            t for t in trds
            if all(
                tok in (t.get("umd_nm") or "")
                or tok in (t.get("name") or "")
                or tok in (t.get("jibun") or "")
                or tok in (t.get("kind") or "")
                for tok in tokens
            )
        ]
    else:
        matched = trds
    meta = _trade_payload().get("meta") or {}
    return jsonify(ok=True, total=len(matched), trades=matched[:20], meta=meta)


@app.get("/api/parcel_trades")
def parcel_trades():
    """정적 필지 카드(p1~p7)용: 지번·동으로 실거래/참고거래/유사거래/매물을 조회한다."""
    umd = (request.args.get("umd") or "").strip()
    jibun = (request.args.get("jibun") or "").strip()
    name = (request.args.get("name") or "").strip()
    q = (request.args.get("q") or "").strip() or f"{umd} {jibun or name}".strip()
    if not q:
        return jsonify(ok=False, error="umd/jibun 또는 q가 필요합니다."), 400
    building = find_building(q, q)
    if not umd:
        umd = extract_umd(q) or (extract_umd(building.get("plat_plc") or "") if building else "") or "사직동"
    jkey = jibun or extract_jibun(q)
    names = [(building.get("bld_nm") if building else ""), name]
    hint = (request.args.get("hint") or "").strip()
    hint_kind = ""
    if hint in ("상가", "상업", "상업·업무", "상업업무"):
        hint_kind = "상업·업무"
    elif hint in ("아파트", "재건축", "재개발아파트"):
        hint_kind = "아파트"
    ctx = trade_context(umd, jkey, names, building, hint_kind=hint_kind, min_name_len=(2 if name else 3))
    prop_kind = ctx["prop_kind"]
    similar = ctx["similar_db"]
    listings = []
    listing_meta = _no_listing_meta()
    similar_meta = None
    try:
        lat = float(request.args.get("lat"))
        lng = float(request.args.get("lng"))
    except Exception:
        lat = lng = None
    pnu = re.sub(r"\D", "", request.args.get("pnu") or "")
    if len(pnu) != 19:
        pnu = pnu_from_query(f"{umd} {jibun or name}") or ""
    danji_items = None
    if lat is not None and lng is not None and prop_kind in ("아파트", ""):
        danji_items = _zigbang_on_danjis(lat, lng)
    aug = augment_with_live_trades(
        ctx, pnu, lat, lng, land=None, umd=umd, hint_kind=hint_kind, danji_items=danji_items, building=building
    )
    prop_kind = aug["prop_kind"]
    similar = aug["similar_trades"]
    similar_meta = aug["similar_meta"]
    fl = floors_for_pnu(pnu) if len(pnu) == 19 else []
    shop_house = _shop_house_info(prop_kind, building, fl)
    valuation = compute_valuation(
        None, None, building, prop_kind, aug["exact_trades"], similar,
        cm_rows=aug.get("cm_rows"), target_pnu=pnu, floors=fl, shop_house=shop_house,
    )
    if lat is not None and lng is not None:
        if prop_kind in ("아파트", "") and danji_items is None:
            danji_items = _zigbang_on_danjis(lat, lng)
        listings, listing_meta = build_listings(
            lat, lng, prop_kind, jkey, building, danji_items or [], umd, danji=aug.get("danji"), target_pnu=pnu,
            floors=fl, shop_house=shop_house,
        )
    floor_rent = None
    if lat is not None and lng is not None:
        floor_rent = compute_floor_rent(lat, lng, prop_kind, floors=fl, building=building)
    rent_market = None
    if lat is not None and lng is not None:
        rent_market = compute_rent_market(
            lat, lng, prop_kind,
            target_area=(valuation or {}).get("target_area") or 0,
            sale_est=(valuation or {}).get("est_total") or 0,
            building=building, umd=umd,
            rent_trades=aug.get("rent_trades") or [],
            danji_id=aug.get("danji_id"),
            similar_trades=aug.get("similar_trades") or [],
        )
    return jsonify(
        ok=True,
        prop_kind=prop_kind,
        exact_trades=aug["exact_trades"],
        nearby_trades=aug["nearby_trades"],
        similar_trades=similar,
        trades_meta=aug["trades_meta"],
        similar_meta=similar_meta,
        listings=listings,
        listing_meta=listing_meta,
        valuation=valuation,
        shop_house=shop_house,
        floor_rent=floor_rent,
        rent_market=rent_market,
        building=building,
    )


def encode_geohash(lat: float, lon: float, precision: int = 5) -> str:
    base32 = "0123456789bcdefghjkmnpqrstuvwxyz"
    lat_iv, lon_iv = [-90.0, 90.0], [-180.0, 180.0]
    gh, bits, bit, ch, even = [], [16, 8, 4, 2, 1], 0, 0, True
    while len(gh) < precision:
        if even:
            mid = (lon_iv[0] + lon_iv[1]) / 2
            if lon > mid:
                ch |= bits[bit]
                lon_iv[0] = mid
            else:
                lon_iv[1] = mid
        else:
            mid = (lat_iv[0] + lat_iv[1]) / 2
            if lat > mid:
                ch |= bits[bit]
                lat_iv[0] = mid
            else:
                lat_iv[1] = mid
        even = not even
        if bit < 4:
            bit += 1
        else:
            gh.append(base32[ch])
            bit = 0
            ch = 0
    return "".join(gh)


def _zb_headers(apt: bool = True):
    h = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "x-zigbang-platform": "www",
        "Origin": "https://www.zigbang.com",
        "Referer": "https://www.zigbang.com/",
    }
    if apt:
        h["sdk-version"] = "0.135.0"
    return h


_ZB_CACHE = {}


def _zb_cached(key, ttl, fn):
    now = time.time()
    hit = _ZB_CACHE.get(key)
    if hit and (now - hit[0]) < ttl:
        return hit[1]
    val = fn()
    if val is not None:
        if len(_ZB_CACHE) > 400:
            _ZB_CACHE.clear()
        _ZB_CACHE[key] = (now, val)
    return val


def _zigbang_on_danjis(lat: float, lng: float):
    """직방 단지 시세 목록을 가까운 순으로 돌려준다. (거리는 요청 좌표 기준으로 매번 계산)"""
    gh = encode_geohash(lat, lng, 5)

    def _do():
        try:
            r = requests.get(
                f"https://apis.zigbang.com/apt/locals/prices/on-danjis?geohash={gh}",
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=5,
            )
            if r.status_code == 200:
                data = r.json()
                return list(data.get("filtered") or data.get("unfiltered") or [])
        except Exception:
            pass
        return None

    raw = _zb_cached(("danjis", gh), 300, _do) or []
    out = []
    for it in raw:
        c = dict(it)
        try:
            ilat = float(it.get("lat") or lat)
            ilng = float(it.get("lng") or lng)
            c["_dist"] = math.hypot(ilat - lat, ilng - lng) * 111.0
        except Exception:
            c["_dist"] = 99.0
        out.append(c)
    out.sort(key=lambda x: x.get("_dist", 99.0))
    return out


def _live_similar_from_danjis(items, lat: float, lng: float, limit: int = 10, exclude_id=None):
    """아파트 유형일 때만 쓰는 직방 단지 시세(아파트 단지만)."""
    out = []
    for it in items:
        rt = it.get("real_type") or "아파트"
        if rt != "아파트":
            continue
        if exclude_id is not None and it.get("id") == exclude_id:
            continue
        d_km = it.get("_dist", 99.0)
        if d_km > 2.0:
            continue
        price = it.get("price") or {}
        sales = price.get("sales") or {}
        offer = price.get("offer") or {}
        avg_p = sales.get("avg")
        min_p = sales.get("min")
        max_p = sales.get("max")
        per_a = sales.get("perArea")
        if not avg_p and not offer.get("avg"):
            continue
        p_str = f"실거래 평균 {avg_p:,}만" if avg_p else f"호가 평균 {offer.get('avg'):,}만"
        rng = f" ({min_p:,}~{max_p:,}만)" if (min_p and max_p and min_p != max_p) else ""
        per_str = f" · 3.3㎡당 {per_a:,}만" if per_a else ""
        out.append({
            "kind": "아파트",
            "umd_nm": f"반경 {d_km:.1f}km",
            "jibun": "",
            "name": it.get("name") or "인근 단지",
            "area": 0,
            "floor": "",
            "deal_amount": f"{p_str}{rng}{per_str}",
            "deal_ym": "직방",
            "deal_day": "",
            "summary": f"[아파트 · {d_km:.1f}km] {it.get('name')} — {p_str}{rng}{per_str}",
        })
        if len(out) >= limit:
            break
    return out


# ---------------------------------------------------------------------------
# 전국 실시간 실거래 연동 (직방 · 콘마켓) — DATA_GO_KR_KEY 없이 동작
# ---------------------------------------------------------------------------
LIVE_TTL_SEC = 6 * 3600
LIVE_TTL_LONG = 24 * 3600

# 콘마켓 similar-transactions 의 icon_type ↔ 우리 물건 유형
#   · 콘마켓 필터 값: all / land(토지) / slh(단독·다가구) / srbld(상업·업무) / indu(공장·창고)
#   · 단독주택은 'all'(전 유형 혼합·거리순 50건)에 묻혀 2014~2017년 거래만 잡히던 문제가 있어
#     전용 필터 'slh'를 쓴다. 'slh' 응답 행의 icon_type은 'sfh'로 내려온다.
CM_ICON_BY_KIND = {"상업·업무": "srbld", "토지": "land", "아파트": "apt", "단독주택": "slh", "공장·창고": "indu", "": "all"}
CM_KIND_BY_ICON = {
    "comm": "상업·업무",
    "srbld": "상업·업무",
    "land": "토지",
    "sfh": "단독주택",
    "slh": "단독주택",
    "fac": "공장·창고",
    "indu": "공장·창고",
}


def _cache_read(key: str, ttl: float):
    """live_cache(SQLite)에서 TTL 이내의 응답을 읽는다."""
    try:
        conn = get_db()
        try:
            row = conn.execute("SELECT payload, ts FROM live_cache WHERE key = ?", (key,)).fetchone()
        finally:
            conn.close()
        if row and (time.time() - (row[1] or 0)) < ttl:
            return json.loads(row[0])
    except Exception:
        pass
    return None


def _cache_write(key: str, payload):
    try:
        conn = get_db()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO live_cache (key, payload, ts) VALUES (?, ?, ?)",
                (key, json.dumps(payload, ensure_ascii=False), time.time()),
            )
            conn.commit()
        finally:
            conn.close()
    except Exception:
        pass


def _zb_get_json(url: str, params=None, timeout: float = 3.5):
    try:
        r = requests.get(url, params=params, headers=_zb_headers(True), timeout=timeout)
        if r.status_code == 200:
            return r.json()
    except Exception:
        pass
    return None


def zigbang_danji_by_pnu(pnu: str):
    """19자리 PNU → 직방 아파트 단지 id. 아파트 단지가 아니면 None."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return None
    key = f"zb_main_pnu:{pnu}"
    hit = _cache_read(key, LIVE_TTL_LONG)
    if hit is not None:
        return hit.get("id") or None
    data = _zb_get_json(
        "https://apis.zigbang.com/v2/areaDanjiId/mainByPnu", {"pnu": pnu}, timeout=3.5
    )
    did = data.get("id") if isinstance(data, dict) else None
    _cache_write(key, {"id": did})
    return did or None


def zigbang_danji_detail_cached(did):
    if not did:
        return None
    key = f"zb_danji:{did}"
    hit = _cache_read(key, LIVE_TTL_LONG)
    if hit is not None:
        return hit
    d = _zb_get_json(f"https://apis.zigbang.com/apt/danjis/{did}", timeout=4.0)
    if isinstance(d, dict):
        keep = (
            "id", "name", "local1", "local2", "local3", "bunji", "bcode", "lat", "lng",
            "roadAddress", "jibunAddress", "category2", "총세대수", "사용승인일", "real_type",
        )
        slim = {k: d.get(k) for k in keep}
        _cache_write(key, slim)
        return slim
    return None


def zigbang_rt_prices(did, deal_type: str = "sales", limit: int = 30):
    """직방 단지 실거래 목록 (전국 · 최근순). cache.db 에 6시간 캐시."""
    if not did:
        return []
    key = f"zb_rt:{did}:{deal_type}:{limit}"
    hit = _cache_read(key, LIVE_TTL_SEC)
    if hit is not None:
        return hit
    data = _zb_get_json(
        f"https://apis.zigbang.com/apt/danjis/{did}/rt-prices",
        {"dealType": deal_type, "offset": 0, "limit": limit},
        timeout=4.0,
    )
    items = (data or {}).get("data") if isinstance(data, dict) else None
    if not isinstance(items, list) or not items:
        return []
    _cache_write(key, items)
    return items


def zigbang_rt_prices_full(did, deal_type: str = "sales", limit: int = 100):
    """직방 단지 실거래 + 단지 전체 평형 목록(areaInfos)을 함께 돌려준다(6시간 캐시).

    [2026.12.26.5] 평형별 추정가 확대용 — rt-prices 응답의 areaInfos(단지 분양 평형 전체 목록)와
    최근 1~2년 전체 평형 거래를 한 번에 받는다(offset 페이지는 API가 안 먹어 100건 상한).
    """
    if not did:
        return {"data": [], "areaInfos": {}}
    key = f"zb_rt_full:{did}:{deal_type}:{limit}"
    hit = _cache_read(key, LIVE_TTL_SEC)
    if hit is not None:
        return hit
    data = _zb_get_json(
        f"https://apis.zigbang.com/apt/danjis/{did}/rt-prices",
        {"dealType": deal_type, "offset": 0, "limit": limit},
        timeout=4.5,
    )
    items = (data or {}).get("data") if isinstance(data, dict) else None
    ai = (data or {}).get("areaInfos") if isinstance(data, dict) else None
    out = {
        "data": items if isinstance(items, list) else [],
        "areaInfos": ai if isinstance(ai, dict) else {},
    }
    if out["data"]:
        _cache_write(key, out)
    return out


def _zb_date_parts(rt_date: str):
    m = re.match(r"\s*(\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})", rt_date or "")
    if not m:
        return "", ""
    yy, mm, dd = m.groups()
    return f"20{yy}{mm.zfill(2)}", dd.zfill(2)


def _zb_trade_item(rt, danji, kind: str = "아파트"):
    ym, day = _zb_date_parts(rt.get("rtDealDate") or "")
    try:
        amt = f"{int(rt.get('rtPrice')):,}"
    except Exception:
        amt = str(rt.get("rtPrice") or "")
    try:
        area = round(float(rt.get("rtArea")), 2)
    except Exception:
        area = 0
    flr = rt.get("rtFloor")
    item = {
        "kind": kind,
        "umd_nm": (danji or {}).get("local3") or "",
        "jibun": (danji or {}).get("bunji") or "",
        "name": (danji or {}).get("name") or "",
        "area": area,
        "floor": "" if flr is None else str(flr),
        "deal_amount": amt,
        "deal_ym": ym,
        "deal_day": day,
        "source": "직방",
    }
    try:
        if rt.get("pynPrice"):
            item["unit_man_py"] = int(rt["pynPrice"])
    except Exception:
        pass
    # [2026.12.26.6] 직방 전세·월세 실거래(dealType=rent 응답: rtDealType charter=전세 / rent=월세)
    dtyp = str(rt.get("rtDealType") or "sales").strip().lower()
    if dtyp in ("charter", "rent"):
        item["deal_type"] = "전세" if dtyp == "charter" else "월세"
        if dtyp == "rent":
            try:
                item["rent_man"] = int(rt.get("rtPriceRent") or 0)
            except Exception:
                pass
    # 직방 areaInfos(공급면적·공급평형) — 평형별 칩을 공급평형 기준으로 표시하는 데 쓴다
    try:
        ai = rt.get("areaInfos") or []
        if isinstance(ai, list) and ai and isinstance(ai[0], dict):
            a0 = ai[0]
            if a0.get("m2") not in (None, ""):
                item["supply_m2_raw"] = str(a0.get("m2"))
            if a0.get("p") not in (None, ""):
                item["supply_p_raw"] = str(a0.get("p"))
    except Exception:
        pass
    if rt.get("roomTypeId") not in (None, ""):
        item["room_type_id"] = str(rt.get("roomTypeId"))
    return item


def _cm_fetch_similar(pnu: str, lat: float, lng: float, icon_type: str, distance: int = 500, limit: int = 50):
    """콘마켓 공개 API: 필지 반경 거래(실거래) 목록. distance_m=0 이 이 필지 자체 거래.

    API는 거리순으로 최대 50건(limit 상한 50, 100 이상은 400 오류)을 준다. 최신 거래까지 닿도록
    같은 반경에서 상한인 50건을 받고, 추정가 계산에서 최신 거래부터 골라 쓴다.
    캐시 키에 limit을 포함해 예전 21건 캐시와 섞이지 않게 한다.
    """
    key = f"cm_sim:{pnu}:{icon_type}:{distance}:{limit}"
    hit = _cache_read(key, LIVE_TTL_SEC)
    if hit is not None:
        return hit
    try:
        r = requests.get(
            "https://www.conmarket.net/api/discovery/similar-transactions",
            params={
                "pnu": pnu, "lat": lat, "lon": lng,
                "distance_m": distance, "icon_type": icon_type, "limit": limit,
            },
            headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"},
            timeout=6.0,
        )
        if r.status_code == 200:
            data = r.json()
            if isinstance(data, list):
                _cache_write(key, data)
                return data
    except Exception:
        pass
    return []


def _cm_parcel_address(pid: str):
    if not pid:
        return ""
    key = f"cm_parcel:{pid}"
    hit = _cache_read(key, LIVE_TTL_LONG)
    if hit is not None:
        return hit.get("address") or ""
    try:
        r = requests.get(
            f"https://www.conmarket.net/api/discovery/similar-transactions/parcel/{urllib.parse.quote(str(pid))}",
            headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"},
            timeout=3.0,
        )
        if r.status_code == 200:
            d = r.json()
            addr = d.get("address") or ""
            _cache_write(key, {"address": addr})
            return addr
    except Exception:
        pass
    return ""


def _cm_row_item(r, umd_name: str, address: str = ""):
    kind = CM_KIND_BY_ICON.get(r.get("icon_type") or "", "기타")
    ymd = str(r.get("deal_ymd") or "")
    ym = ymd[:7].replace("-", "") if len(ymd) >= 7 else ""
    day = ymd[8:10] if len(ymd) >= 10 else ""
    try:
        amt = f"{int(round(float(r.get('price') or 0) / 10000)):,}"
    except Exception:
        amt = ""
    try:
        unit_man = int(round(float(r.get("price_py") or 0) / 10000))
    except Exception:
        unit_man = 0
    area = 0
    if kind in ("토지", "단독주택"):
        try:
            area = round(float(r.get("land_extent") or 0), 1)
        except Exception:
            area = 0
    # 비교사례 지도용 원본 좌표(콘마켓 similar-transactions 행의 lat/lon). 값이 없으면 None.
    def _coord(v):
        try:
            f = float(v)
            return f if math.isfinite(f) else None
        except Exception:
            return None
    row_lat = _coord(r.get("lat"))
    row_lng = _coord(r.get("lon") if r.get("lon") is not None else r.get("lng"))
    item = {
        "kind": kind, "lat": row_lat, "lng": row_lng,
        "umd_nm": umd_name,
        "jibun": "",
        "name": address or f"{kind} 거래",
        "area": area,
        "floor": "",
        "deal_amount": amt,
        "deal_ym": ym,
        "deal_day": day,
        "source": "콘마켓",
        "cm_pnu": str(r.get("pnu") or ""),
        "cm_pid": str(r.get("pk_build_mapper_group") or r.get("pnu") or ""),
        "price_won": float(r.get("price") or 0),
        "price_py_won": float(r.get("price_py") or 0),
        "land_extent": float(r.get("land_extent") or 0),
        "dist_m": float(r.get("distance_m") or 0),
        "deal_ymd": ymd,
    }
    if unit_man > 0:
        item["unit_man_py"] = unit_man
    return item


# ---------------------------------------------------------------------------
# 핀테이트(fintate.com) 필지 실거래 — 국토교통부 실거래가 원본 기반(무인증)
#   · 국토부 토지 매매 실거래가는 지번이 마스킹(예: 6**)되어 내려오는데,
#     핀테이트는 필지 특성(면적·지목·용도지역·도로조건·소유 정보)으로 PNU에
#     매칭한 거래를 필지별로 보여 준다(토지 pnuConfidence=CONFIRMED).
#   · 예: 양산시 평산동 678-3 → 2016-11-09 2억 · 2014-10-18 1억 700만(309㎡)
#   · 과호출을 막기 위해 7일 캐시하고, 실패·429 응답은 조용히 빈 목록으로 넘긴다.
# ---------------------------------------------------------------------------
FINTATE_TTL_SEC = 7 * 86400
FINTATE_KIND_BY_TYPE = {
    "LAND": "토지",
    "COMMERCIAL": "상업·업무",
    "APARTMENT": "아파트",
    "DETACHED_HOUSE": "단독주택",
    "ROW_HOUSE": "연립·다세대",
    "OFFICETEL": "오피스텔",
    "INDUSTRIAL": "공장·창고",
}


def _jibun_from_pnu(pnu: str) -> str:
    try:
        bun = str(int(pnu[11:15]))
        ji = str(int(pnu[15:19]))
        jb = f"{bun}-{ji}" if ji != "0" else bun
        return "산" + jb if pnu[10] == "2" else jb
    except Exception:
        return ""


def _fintate_parcel_trades(pnu: str):
    """19자리 PNU → 필지 실거래 목록(핀테이트 공개 조회, 해제 거래 제외)."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return []
    key = f"fintate_trades2:{pnu}"
    hit = _cache_read(key, FINTATE_TTL_SEC)
    if hit is not None:
        return hit
    try:
        r = requests.get(
            "https://fintate.com/api/map/parcel-trades",
            params={"pnu": pnu, "size": 200, "page": 0},
            headers={"User-Agent": "BibiMapExplorer/1.0", "Accept": "application/json"},
            timeout=3.0,
        )
        if r.status_code != 200:
            return []
        data = r.json()
    except Exception:
        return []
    rows = data.get("rows") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return []
    slim = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        if row.get("canceledAt"):
            continue
        pt = row.get("propertyType") or ""
        conf = row.get("pnuConfidence")
        if pt == "LAND" and conf != "CONFIRMED":
            continue
        slim.append({
            "propertyType": pt,
            "dealDate": row.get("dealDate"),
            "dealAmount": row.get("dealAmount"),
            "dealArea": row.get("dealArea"),
            "exclusiveArea": row.get("exclusiveArea"),
            "totalArea": row.get("totalArea"),
            "platArea": row.get("platArea"),
            "ledgerSiteArea": row.get("ledgerSiteArea"),
            "ledgerFloorArea": row.get("ledgerFloorArea"),
            "floorNo": row.get("floorNo"),
            "houseType": row.get("houseType"),
            "buildingUse": row.get("buildingUse"),
            "complexName": row.get("complexName"),
            "dealType": row.get("dealType"),
            "pnuConfidence": conf,
        })
    _cache_write(key, slim)
    return slim


def _fintate_trade_item(row, umd: str = "", jibun: str = ""):
    """핀테이트 필지 거래 1건 → 이 앱의 실거래 항목 형식.

    · DETACHED_HOUSE(단독·다가구): 전용면적이 없고 연면적·대지면적만 있다 → area는 연면적, area_label='연면적'
    · ROW_HOUSE(연립·다세대)/OFFICETEL(오피스텔): exclusiveArea → area, floorNo → floor, complexName → name
    · 면적이 없으면 가짜 0 대신 None(미기재), 평당가는 면적이 있을 때만 계산한다.
    """
    kind = FINTATE_KIND_BY_TYPE.get(row.get("propertyType") or "")
    if not kind:
        return None
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", str(row.get("dealDate") or ""))
    if not m:
        return None
    try:
        won = float(row.get("dealAmount") or 0)
    except Exception:
        won = 0
    try:
        amt = f"{int(round(won / 10000)):,}"
    except Exception:
        amt = ""

    def _pos(v):
        try:
            f = float(v)
            return round(f, 2) if f > 0 else None
        except Exception:
            return None

    area = None
    area_label = ""
    if kind == "단독주택":
        # 국토부 단독·다가구 실거래에는 전용면적이 없다. 건축물대장 연면적 또는 국토부 연면적(totalFloorAr)만 쓴다.
        ledger_flr = _pos(row.get("ledgerFloorArea"))
        total_flr = _pos(row.get("totalArea"))
        if ledger_flr or total_flr:
            area = ledger_flr or total_flr
            area_label = "연면적"
        else:
            area = _pos(row.get("dealArea")) or _pos(row.get("exclusiveArea"))
    else:
        area = _pos(row.get("exclusiveArea")) or _pos(row.get("dealArea")) or _pos(row.get("totalArea"))
    land_area = _pos(row.get("ledgerSiteArea")) or _pos(row.get("platArea"))

    if kind == "토지":
        name = row.get("houseType") or "토지"
    elif kind == "상업·업무":
        name = row.get("buildingUse") or row.get("complexName") or "상업·업무"
    elif kind == "단독주택":
        name = row.get("houseType") and f"{row.get('houseType')}주택" or "단독주택"
    elif kind == "연립·다세대":
        name = row.get("complexName") or (row.get("houseType") and f"{row.get('houseType')}주택" or "연립·다세대")
    elif kind == "오피스텔":
        name = row.get("complexName") or "오피스텔"
    else:
        name = row.get("complexName") or "아파트"
    flr = row.get("floorNo")
    item = {
        "kind": kind,
        "umd_nm": umd,
        "jibun": jibun,
        "name": name,
        "area": area,
        "area_label": area_label,
        "floor": "" if flr in (None, "") else str(flr),
        "deal_amount": amt,
        "deal_ym": f"{m.group(1)}{m.group(2)}",
        "deal_day": m.group(3),
        "deal_ymd": m.group(0),
        "source": "핀테이트",
    }
    if land_area:
        item["land_area"] = land_area
    if area and won > 0:
        item["unit_man_py"] = int(round((won / 10000) / (area / PY_SQM)))
    return item


# 핀테이트(fintate.com) 주변 실거래 — /api/map/dots (bbox·무인증)
#   · 콘마켓 similar-transactions 에 누락되는 인근 필지 거래(예: 사직동 98-11 2024-07-16 26억)를
#     반경 500m 안에서 보강한다. dots 는 필지마다 최근 거래 1건 요약(거래일·금액·건물면적·대지면적).
#   · 응답이 없거나 429·오류면 조용히 빈 목록을 돌려 콘마켓 결과만 쓰는 폴백으로 동작한다.
#   · 같은 좌표 조회는 7일 SQLite 캐시(fintate_dots:), timeout 2.5초.
FINTATE_DOTS_URL = "https://fintate.com/api/map/dots"
FINTATE_NEARBY_RADIUS_M = 500
FINTATE_NEARBY_TTL_SEC = FINTATE_TTL_SEC
FINTATE_NEARBY_TYPE = {
    "상업·업무": "COMMERCIAL",
    "토지": "LAND",
    "단독주택": "DETACHED_HOUSE",
    "공장·창고": "INDUSTRIAL",
    "연립·다세대": "ROW_HOUSE",
    "오피스텔": "OFFICETEL",
}


def _haversine_m(lat1, lng1, lat2, lng2):
    try:
        p1, p2 = math.radians(float(lat1)), math.radians(float(lat2))
        dp = p2 - p1
        dl = math.radians(float(lng2) - float(lng1))
        h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * 6371000.0 * math.asin(min(1.0, math.sqrt(h)))
    except Exception:
        return None


def _fintate_nearby_dots(lat, lng, prop_kind, radius=FINTATE_NEARBY_RADIUS_M):
    """좌표 반경 주변 필지별 최근 실거래(dots) — 무인증 공개 JSON, 7일 캐시."""
    pt = FINTATE_NEARBY_TYPE.get(prop_kind)
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        return []
    if not pt or not (-90 < lat < 90 and -180 < lng < 180):
        return []
    key = f"fintate_dots:{pt}:{round(lat, 5)}:{round(lng, 5)}:{radius}"
    hit = _cache_read(key, FINTATE_NEARBY_TTL_SEC)
    if hit is not None:
        return hit
    dlat = radius / 111320.0
    dlng = radius / (111320.0 * max(0.2, math.cos(math.radians(lat))))
    try:
        r = requests.get(
            FINTATE_DOTS_URL,
            params={
                "minLat": round(lat - dlat, 6), "maxLat": round(lat + dlat, 6),
                "minLon": round(lng - dlng, 6), "maxLon": round(lng + dlng, 6),
                "dealKind": "TRADE", "propertyType": pt, "limit": 8000,
            },
            headers={"User-Agent": "BibiMapExplorer/1.0", "Accept": "application/json"},
            timeout=2.5,
        )
        if r.status_code != 200:
            return []
        data = r.json()
    except Exception:
        return []
    dots = data.get("dots") if isinstance(data, dict) else None
    if not isinstance(dots, list):
        return []
    slim = []
    for x in dots:
        if not isinstance(x, dict):
            continue
        if x.get("propertyType") != pt:
            continue
        if x.get("dealKind") not in (None, "", "TRADE"):
            continue
        pnu = str(x.get("pnu") or "")
        if len(pnu) != 19 or not pnu.isdigit():
            continue
        d = str(x.get("dealDate") or "")
        if len(d) < 10:
            continue
        try:
            if float(x.get("dealAmount") or 0) <= 0:
                continue
        except Exception:
            continue
        slim.append({
            "pnu": pnu,
            "lat": x.get("lat"), "lon": x.get("lon"),
            "structureType": x.get("structureType") or "",
            "pnuSource": x.get("pnuSource") or "",
            "dealDate": d[:10], "dealAmount": float(x.get("dealAmount") or 0),
            "area": float(x.get("area") or 0), "landArea": float(x.get("landArea") or 0),
            "buildingUse": x.get("buildingUse") or "", "useLabel": x.get("useLabel") or "",
            "dealCount": x.get("dealCount"),
        })
    _cache_write(key, slim)
    return slim


def _fintate_rent_dots(lat, lng, prop_kind, radius=500):
    """좌표 반경 주변 필지별 최근 전·월세 실거래(dots, dealKind=RENT) — 무인증 공개 JSON, 7일 캐시.

    · 핀테이트 /api/map/dots?dealKind=RENT 가 국토교통부 전·월세 실거래(전세 deposit·monthlyRent=0,
      월세 deposit+monthlyRent)를 필지 단위로 내려준다.
    · 공동주택(연립·다세대·아파트·오피스텔)에서만 쓴다.
    """
    pt = FINTATE_NEARBY_TYPE.get(prop_kind)
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        return []
    if not pt or not (-90 < lat < 90 and -180 < lng < 180):
        return []
    key = f"fintate_rent:{pt}:{round(lat, 5)}:{round(lng, 5)}:{radius}"
    hit = _cache_read(key, FINTATE_NEARBY_TTL_SEC)
    if hit is not None:
        return hit
    dlat = radius / 111320.0
    dlng = radius / (111320.0 * max(0.2, math.cos(math.radians(lat))))
    try:
        r = requests.get(
            FINTATE_DOTS_URL,
            params={
                "minLat": round(lat - dlat, 6), "maxLat": round(lat + dlat, 6),
                "minLon": round(lng - dlng, 6), "maxLon": round(lng + dlng, 6),
                "dealKind": "RENT", "propertyType": pt, "limit": 8000,
            },
            headers={"User-Agent": "BibiMapExplorer/1.0", "Accept": "application/json"},
            timeout=3.0,
        )
        if r.status_code != 200:
            return []
        data = r.json()
    except Exception:
        return []
    dots = data.get("dots") if isinstance(data, dict) else None
    if not isinstance(dots, list):
        return []
    slim = []
    for x in dots:
        if not isinstance(x, dict):
            continue
        if x.get("propertyType") != pt:
            continue
        if str(x.get("dealKind") or "").upper() != "RENT":
            continue
        pnu = str(x.get("pnu") or "")
        if len(pnu) != 19 or not pnu.isdigit():
            continue
        d = str(x.get("dealDate") or "")
        if len(d) < 10:
            continue
        try:
            area = float(x.get("area") or 0)
            dep = float(x.get("deposit") or 0)
            mrent = float(x.get("monthlyRent") or 0)
            dlat2 = float(x.get("lat")); dlng2 = float(x.get("lon"))
        except Exception:
            continue
        if area <= 0 or dep <= 0:
            continue
        slim.append({
            "pnu": pnu, "lat": dlat2, "lon": dlng2, "dealDate": d[:10],
            "area": round(area, 2), "deposit": dep, "monthlyRent": mrent,
        })
    _cache_write(key, slim)
    return slim


def _zb_nearby_rent_samples(lat, lng, prop_kind, exclude_id=None, max_danjis=4, radius_m=700, per_limit=30):
    """[2026.12.27.1] 2순위 전·월세 표본 — 반경 안 인근 동일 유형 단지의 직방 전세·월세 실거래(dealType=rent).

    (예: 사직동 98-6 삼정지성빌라 → 반경 54m 사직리첸스빌 등 직방 인근 단지)
    돌려주는 것: (samples, used_danjis) — samples 각각은 deposit/area/monthlyRent/deal_ym/deal_day/name/dist_m/lat/lng.
    """
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        return [], []
    # 직방 on-danjis 는 아파트 단지만 내려온다 — 2순위(인근 동일 유형 단지)는 아파트일 때만 쓴다.
    if str(prop_kind or "") != "아파트":
        return [], []
    items = _zigbang_on_danjis(lat, lng) or []
    out, used = [], []
    for it in items:
        did = it.get("id")
        if did is None or (exclude_id is not None and str(did) == str(exclude_id)):
            continue
        try:
            d_m = float(it.get("_dist") or 99.0) * 1000.0
        except Exception:
            continue
        if d_m <= 0 or d_m > radius_m:
            continue
        rt = str(it.get("real_type") or "아파트").strip()
        if rt != "아파트":
            continue
        try:
            rts = zigbang_rt_prices(did, "rent", per_limit) or []
        except Exception:
            rts = []
        got = 0
        for row in rts:
            if not isinstance(row, dict) or row.get("isCancellation"):
                continue
            dtyp = str(row.get("rtDealType") or "").strip().lower()
            if dtyp not in ("charter", "rent"):
                continue
            try:
                area_t = float(row.get("rtArea") or 0)
                dep = float(row.get("rtPrice") or 0) * 10000.0
                rent = (float(row.get("rtPriceRent") or 0) * 10000.0) if dtyp == "rent" else 0.0
            except Exception:
                continue
            if area_t <= 0 or dep <= 0:
                continue
            if dtyp == "rent" and rent <= 0:
                continue
            ym, day = _zb_date_parts(row.get("rtDealDate") or "")
            out.append({
                "deposit": dep, "area": area_t, "monthlyRent": rent if dtyp == "rent" else 0.0,
                "deal_ym": ym, "deal_day": day, "name": str(it.get("name") or ""),
                "dist_m": int(round(d_m)), "lat": it.get("lat"), "lng": it.get("lng"),
            })
            got += 1
        if got:
            used.append({"name": str(it.get("name") or ""), "dist_m": int(round(d_m)), "n": got})
        if len(used) >= max_danjis:
            break
    return out, used


def _fintate_rent_dots_similar(lat, lng, prop_kind, radius=500):
    """[2026.12.27.1] 3순위 전·월세 표본 — 인근 유사 주거 유형(아파트 ↔ 연립·다세대 ↔ 오피스텔) 전·월세 실거래 dots."""
    sim = {
        "아파트": ("연립·다세대", "오피스텔"),
        "연립·다세대": ("아파트", "오피스텔"),
        "오피스텔": ("아파트", "연립·다세대"),
    }.get(prop_kind, ())
    out = []
    for k in sim:
        try:
            dots = _fintate_rent_dots(lat, lng, k, radius) or []
        except Exception:
            dots = []
        for x in dots:
            try:
                d = _haversine_m(lat, lng, x["lat"], x["lon"])
            except Exception:
                continue
            if d <= radius:
                y = dict(x)
                y["_kind"] = k
                y["_dist_m"] = round(d, 1)
                out.append(y)
    return out


def _fintate_rent_similar_items(lat, lng, prop_kind, umd="", target_pnu="", limit=10, danji_id=None):
    """주변 전·월세 실거래 dots → 유사거래 탭용 항목(반경 500m·같은 유형)."""
    if prop_kind not in ("아파트", "연립·다세대", "오피스텔"):
        return []
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        return []
    dots = _fintate_rent_dots(lat, lng, prop_kind, 500) or []
    out = []
    seen = set()
    for x in dots:
        if target_pnu and x["pnu"] == target_pnu:
            continue
        dist = _haversine_m(lat, lng, x["lat"], x["lon"])
        if dist > 500:
            continue
        mm = re.match(r"(\d{4})-(\d{2})-(\d{2})", x["dealDate"])
        if not mm:
            continue
        dep_man = int(round(x["deposit"] / 10000.0))
        rent_man = int(round(x["monthlyRent"] / 10000.0))
        dt = "월세" if rent_man > 0 else "전세"
        k = (x["pnu"], x["dealDate"], dep_man, rent_man)
        if k in seen:
            continue
        seen.add(k)
        area = float(x["area"])
        jib = _jibun_from_pnu(x["pnu"])
        item = {
            "kind": prop_kind,
            "umd_nm": f"반경 {int(round(dist))}m",
            "jibun": jib,
            "name": f"{umd} {jib}".strip() or "인근 거래",
            "area": round(area, 2),
            "area_label": "전용",
            "floor": "",
            "deal_amount": f"{dep_man:,}",
            "rent_man": rent_man,
            "deal_ym": f"{mm.group(1)}{mm.group(2)}",
            "deal_day": mm.group(3),
            "deal_ymd": x["dealDate"],
            "deal_type": dt,
            "source": "핀테이트",
            "lat": x["lat"], "lng": x["lon"],
            "dist_m": round(dist, 1),
            "f_pnu": x["pnu"],
            "price_won": float(x["deposit"]),
            "unit_man_py": 0,
        }
        if dt == "전세" and area > 0 and dep_man > 0:
            item["unit_man_py"] = int(round(dep_man / (area / PY_SQM)))
        out.append(item)
    out.sort(key=lambda t: (str(t.get("deal_ymd") or ""), -float(t.get("dist_m") or 0)), reverse=True)
    if out:
        return out[:limit]
    # [2026.12.27.1] 2순위 — 같은 유형 전·월세가 0건이면 인근 동일 유형 단지(직방) 전세·월세 실거래
    zb_items = _zb_rent_similar_items(lat, lng, prop_kind, exclude_id=danji_id, limit=limit)
    if zb_items:
        return zb_items
    # 3순위 — 그래도 0건이면 인근 유사 주거 유형(아파트 ↔ 연립·다세대 ↔ 오피스텔) 참고 표본
    sim_dots = _fintate_rent_dots_similar(lat, lng, prop_kind, 500) or []
    out2 = []
    seen2 = set()
    for x in sim_dots:
        if target_pnu and x["pnu"] == target_pnu:
            continue
        mm = re.match(r"(\d{4})-(\d{2})-(\d{2})", x["dealDate"])
        if not mm:
            continue
        dep_man = int(round(x["deposit"] / 10000.0))
        rent_man = int(round(x["monthlyRent"] / 10000.0))
        dt = "월세" if rent_man > 0 else "전세"
        k = (x["pnu"], x["dealDate"], dep_man, rent_man)
        if k in seen2:
            continue
        seen2.add(k)
        area = float(x["area"])
        jib = _jibun_from_pnu(x["pnu"])
        rk = x.get("_kind") or ""
        item = {
            "kind": prop_kind,
            "umd_nm": f"반경 {int(round(float(x.get('_dist_m') or 0)))}m",
            "jibun": jib,
            "name": f"{umd} {jib}".strip() or "인근 거래",
            "area": round(area, 2),
            "area_label": "전용",
            "floor": "",
            "deal_amount": f"{dep_man:,}",
            "rent_man": rent_man,
            "deal_ym": f"{mm.group(1)}{mm.group(2)}",
            "deal_day": mm.group(3),
            "deal_ymd": x["dealDate"],
            "deal_type": dt,
            "source": "핀테이트",
            "lat": x["lat"], "lng": x["lon"],
            "dist_m": round(float(x.get("_dist_m") or 0), 1),
            "f_pnu": x["pnu"],
            "price_won": float(x["deposit"]),
            "unit_man_py": 0,
            "ref_label": f"참고 · 인근 {rk}",
            "ref_kind": rk,
        }
        if dt == "전세" and area > 0 and dep_man > 0:
            item["unit_man_py"] = int(round(dep_man / (area / PY_SQM)))
        out2.append(item)
    out2.sort(key=lambda t: (str(t.get("deal_ymd") or ""), -float(t.get("dist_m") or 0)), reverse=True)
    return out2[:limit]


def _zb_rent_similar_items(lat, lng, prop_kind, exclude_id=None, limit=10):
    """2순위 유사거래용 — 인근 동일 유형 단지(직방)의 전세·월세 실거래를 유사거래 항목으로 바꾼다."""
    samples, _used = _zb_nearby_rent_samples(lat, lng, prop_kind, exclude_id=exclude_id, max_danjis=3, radius_m=700, per_limit=30)
    items = []
    seen = set()
    for x in (samples or []):
        dep_man = int(round(x["deposit"] / 10000.0))
        rent_man = int(round(x["monthlyRent"] / 10000.0))
        if dep_man <= 0:
            continue
        dt = "월세" if rent_man > 0 else "전세"
        ym = str(x.get("deal_ym") or "")
        day = str(x.get("deal_day") or "")
        key = (x.get("name"), ym, day, dep_man, rent_man, round(float(x["area"]), 1))
        if key in seen:
            continue
        seen.add(key)
        area = float(x["area"])
        item = {
            "kind": prop_kind,
            "umd_nm": f"반경 {int(x.get('dist_m') or 0)}m",
            "jibun": "",
            "name": str(x.get("name") or ""),
            "area": round(area, 2),
            "area_label": "전용",
            "floor": "",
            "deal_amount": f"{dep_man:,}",
            "rent_man": rent_man,
            "deal_ym": ym,
            "deal_day": day,
            "deal_ymd": f"{ym}{day}",
            "deal_type": dt,
            "source": "직방",
            "lat": x.get("lat"), "lng": x.get("lng"),
            "dist_m": float(x.get("dist_m") or 0),
            "price_won": float(x["deposit"]),
            "unit_man_py": 0,
            "ref_label": "참고 · 인근 단지",
        }
        if dt == "전세" and area > 0 and dep_man > 0:
            item["unit_man_py"] = int(round(dep_man / (area / PY_SQM)))
        items.append(item)
    items.sort(key=lambda t: (str(t.get("deal_ymd") or ""), -float(t.get("dist_m") or 0)), reverse=True)
    return items[:limit]


# [2026.12.27.2] 전·월세 fallback — 거래사례비교법 + 시장추출 전세가율
#   인근 단지의 (전세 평당가 ÷ 매매 평당가)로 시장 전세가율을 구해 대상 매매 추정가에 곱한다.
#   새 대단지의 높은 전세 평당가를 오래된 소형 건물에 그대로 복사하던 174.9% 같은 왜곡을 없앤다.
def _zb_complex_ratio_candidates(lat, lng, target_area, sale_est, building=None, exclude_id=None,
                                 radius_m=1200, max_candidates=8, min_jeonse=5, min_sale=5, min_monthly=2):
    """직방 인근 아파트 단지별 전세가율·월세 수익률 후보(동일 단지 전세·매매 실거래 기준)."""
    try:
        lat = float(lat); lng = float(lng); area_py = float(target_area or 0) / PY_SQM
        sale_est = float(sale_est or 0)
    except Exception:
        return []
    if area_py <= 0 or sale_est <= 0:
        return []
    target_unit = sale_est / 10000.0 / area_py  # 만원/평
    b = building or {}
    apr = re.sub(r"\D", "", str(b.get("use_apr_day") or ""))
    try:
        target_year = int(apr[:4]) if len(apr) >= 4 else int(b.get("approval_year") or 0)
    except Exception:
        target_year = 0
    try:
        target_hh = float(b.get("hhld_cnt") or 0)
    except Exception:
        target_hh = 0.0
    items = _zigbang_on_danjis(lat, lng) or []
    rough = []
    for it in items:
        if str(it.get("real_type") or "아파트").strip() != "아파트":
            continue
        did = it.get("id")
        if did is None or (exclude_id is not None and str(did) == str(exclude_id)):
            continue
        try:
            dist_m = float(it.get("_dist") or 99.0) * 1000.0
        except Exception:
            continue
        if dist_m <= 0 or dist_m > radius_m:
            continue
        price = it.get("price") or {}
        sales = price.get("sales") or {}
        try:
            per_a = float(sales.get("perArea") or 0)
        except Exception:
            per_a = 0.0
        sd = re.sub(r"\D", "", str(it.get("사용승인일") or ""))
        try:
            yr = int(sd[:4]) if len(sd) >= 4 else 0
        except Exception:
            yr = 0
        try:
            hh = float(it.get("총세대수") or 0)
        except Exception:
            hh = 0.0
        # 연식·규모·가격대·거리가 가까운 단지를 먼저 고른다(새 대단지가 오래된 소형 건물을 덮지 않게).
        score = dist_m / 1000.0
        if target_year and yr:
            score += abs(yr - target_year) * 0.12
        else:
            score += 1.0
        if target_hh > 0 and hh > 0:
            score += abs(math.log(max(hh, 1.0) / max(target_hh, 1.0))) * 0.8
        else:
            score += 0.8
        if target_unit > 0 and per_a > 0:
            score += abs(per_a - target_unit) / target_unit * 2.0
        else:
            score += 1.05
        rough.append((score, dist_m, did, it, per_a, yr, hh))
    rough.sort(key=lambda x: x[0])
    out = []
    for score, dist_m, did, it, per_a, yr, hh in rough[:max_candidates]:
        try:
            rts_sale = zigbang_rt_prices(did, "sales", 50) or []
            rts_rent = zigbang_rt_prices(did, "rent", 50) or []
        except Exception:
            rts_sale, rts_rent = [], []
        sale_units, jeonse_units, m_rent_units, m_dep_units = [], [], [], []
        for rt in rts_sale:
            if not isinstance(rt, dict) or rt.get("isCancellation"):
                continue
            dtyp = str(rt.get("rtDealType") or "sales").strip().lower()
            if dtyp != "sales":
                continue
            try:
                a = float(rt.get("rtArea") or 0); p = float(rt.get("rtPrice") or 0)
            except Exception:
                continue
            if a > 0 and p > 0:
                sale_units.append(p / (a / PY_SQM))
        for rt in rts_rent:
            if not isinstance(rt, dict) or rt.get("isCancellation"):
                continue
            dtyp = str(rt.get("rtDealType") or "").strip().lower()
            try:
                a = float(rt.get("rtArea") or 0); p = float(rt.get("rtPrice") or 0)
                rent = float(rt.get("rtPriceRent") or 0)
            except Exception:
                continue
            if a <= 0 or p <= 0:
                continue
            unit = p / (a / PY_SQM)
            if dtyp == "charter" and p > 0:
                jeonse_units.append(unit)
            elif dtyp == "rent" and rent > 0:
                m_rent_units.append(rent / (a / PY_SQM))
                m_dep_units.append(unit)
        if len(jeonse_units) < min_jeonse:
            continue
        if len(sale_units) >= min_sale:
            sale_unit = _pct(sorted(sale_units), 0.5)
            sale_n = len(sale_units)
        elif per_a > 0:
            sale_unit = per_a
            sale_n = len(sale_units)
        else:
            continue
        if sale_unit <= 0:
            continue
        jeonse_unit = _pct(sorted(jeonse_units), 0.5)
        ratio = jeonse_unit / sale_unit
        if ratio < 0.15 or ratio > 1.0:
            continue
        m_yield = ( _pct(sorted(m_rent_units), 0.5) / sale_unit ) if len(m_rent_units) >= min_monthly else None
        m_dep_ratio = ( _pct(sorted(m_dep_units), 0.5) / sale_unit ) if len(m_dep_units) >= min_monthly else None
        out.append({
            "name": str(it.get("name") or "인근 단지"),
            "dist_m": int(round(dist_m)),
            "year": yr,
            "hhld": int(hh) if hh else 0,
            "sale_unit_man_py": round(sale_unit, 1),
            "jeonse_unit_man_py": round(jeonse_unit, 1),
            "ratio": ratio,
            "jeonse_n": len(jeonse_units),
            "sale_n": sale_n,
            "monthly_n": len(m_rent_units),
            "monthly_yield_ratio": m_yield,
            "monthly_deposit_ratio": m_dep_ratio,
            "score": round(score, 3),
        })
    return out


def _ratio_market_from_candidates(cands, sale_est, target_area):
    """후보 단지들의 전세가율 중앙값 × 대상 매매 추정가 → 적정 전세·월세."""
    if not cands:
        return None
    ratios = sorted(c["ratio"] for c in cands if c.get("ratio") is not None)
    if not ratios:
        return None
    med = _pct(ratios, 0.5)
    if med < 0.15 or med > 1.0:
        return None
    q1 = _pct(ratios, 0.25); q3 = _pct(ratios, 0.75)
    sale_est = float(sale_est or 0)
    area = float(target_area or 0)
    area_py = area / PY_SQM
    if sale_est <= 0 or area_py <= 0:
        return None
    j_amount = int(round(sale_est * med))
    j_unit_man_py = round(j_amount / area_py / 10000.0, 1)
    out = {
        "jeonse": {
            "amount": j_amount,
            "low": int(round(sale_est * q1)),
            "high": int(round(sale_est * q3)),
            "unit_man_py": j_unit_man_py,
            "n": sum(int(c.get("jeonse_n") or 0) for c in cands),
        },
        "jeonse_ratio_pct": round(med * 100.0, 1),
        "ratio_basis": f"인근 유사 단지 {len(cands)}곳의 (전세 평당가 ÷ 매매 평당가) 중앙값 {round(med*100,1)}%",
    }
    yields = sorted(c["monthly_yield_ratio"] for c in cands if c.get("monthly_yield_ratio") is not None)
    deps = sorted(c["monthly_deposit_ratio"] for c in cands if c.get("monthly_deposit_ratio") is not None)
    if yields and deps:
        ymed = _pct(yields, 0.5); yq1 = _pct(yields, 0.25); yq3 = _pct(yields, 0.75)
        dmed = _pct(deps, 0.5)
        if 0 < ymed <= 0.02 and 0 <= dmed <= 1.0:
            rent_won = max(0, int(round(sale_est * ymed)))
            dep_won = max(0, int(round(sale_est * dmed)))
            out["monthly"] = {
                "deposit": dep_won,
                "deposit_man": int(round(dep_won / 10000.0)),
                "rent": rent_won,
                "rent_man": int(round(rent_won / 10000.0)),
                "rent_low_man": int(round(sale_est * yq1 / 10000.0)),
                "rent_high_man": int(round(sale_est * yq3 / 10000.0)),
                "n": sum(int(c.get("monthly_n") or 0) for c in cands),
            }
            out["monthly_basis"] = f"인근 단지 월세/매매 비율 중앙값 월 {round(ymed*100,2)}% · 보증금 비율 {round(dmed*100,1)}%"
    return out


def _similar_dot_ratio_market(sim_dots, sale_samples, prop_kind, sale_est, target_area, sim_rad):
    """3순위 — 인근 유사 주거유형 전·월세 dots ÷ 같은 유형 매매 실거래 평당가로 시장 전세가율을 구한다."""
    try:
        area_py = float(target_area or 0) / PY_SQM
        sale_est = float(sale_est or 0)
    except Exception:
        return None
    if area_py <= 0 or sale_est <= 0:
        return None
    jeonse_units, m_rent_units, m_dep_units, kinds = [], [], [], []
    for x in (sim_dots or []):
        try:
            a = float(x.get("area") or 0); dep = float(x.get("deposit") or 0); mr = float(x.get("monthlyRent") or 0)
        except Exception:
            continue
        if a <= 0 or dep <= 0:
            continue
        kk = str(x.get("_kind") or "")
        if kk and kk not in kinds:
            kinds.append(kk)
        unit_man_py = dep / (a / PY_SQM) / 10000.0
        if mr <= 0:
            jeonse_units.append(unit_man_py)
        else:
            m_rent_units.append(mr / (a / PY_SQM) / 10000.0)
            m_dep_units.append(unit_man_py)
    if len(jeonse_units) < 3:
        return None
    # 매매 비교 표본은 전·월세 dots와 같은 유형(예: 연립·다세대·아파트)만 쓴다.
    kind_set = set(kinds)
    sale_units = []
    for t in (sale_samples or []):
        if not isinstance(t, dict):
            continue
        if str(t.get("deal_type") or "") in ("전세", "월세"):
            continue
        if kind_set and str(t.get("kind") or "") and str(t.get("kind")) not in kind_set:
            continue
        try:
            u = float(t.get("unit_man_py") or 0)
        except Exception:
            u = 0.0
        if u > 0:
            sale_units.append(u)
    if len(sale_units) < 3:
        return None
    sale_unit = _pct(sorted(sale_units), 0.5)  # 만원/평
    if sale_unit <= 0:
        return None
    jeonse_unit = _pct(sorted(jeonse_units), 0.5)
    ratio = jeonse_unit / sale_unit
    if ratio < 0.15 or ratio > 1.0:
        return None
    q1 = max(0.15, ratio * 0.9); q3 = min(1.0, ratio * 1.1)
    j_amount = int(round(sale_est * ratio))
    out = {
        "jeonse": {
            "amount": j_amount,
            "low": int(round(sale_est * q1)),
            "high": int(round(sale_est * q3)),
            "unit_man_py": round(j_amount / area_py / 10000.0, 1),
            "n": len(jeonse_units),
        },
        "jeonse_ratio_pct": round(ratio * 100.0, 1),
        "ratio_basis": f"인근 {'·'.join(kinds) or prop_kind} 전세 실거래 평당가 ÷ 같은 유형 매매 실거래 평당가 = {round(ratio*100,1)}%",
    }
    if len(m_rent_units) >= 2 and len(m_dep_units) >= 2:
        ymed = _pct(sorted(m_rent_units), 0.5) / sale_unit
        dmed = _pct(sorted(m_dep_units), 0.5) / sale_unit
        if 0 < ymed <= 0.02 and 0 <= dmed <= 1.0:
            rent_won = max(0, int(round(sale_est * ymed)))
            dep_won = max(0, int(round(sale_est * dmed)))
            out["monthly"] = {
                "deposit": dep_won, "deposit_man": int(round(dep_won / 10000.0)),
                "rent": rent_won, "rent_man": int(round(rent_won / 10000.0)),
                "rent_low_man": int(round(sale_est * ymed * 0.8 / 10000.0)),
                "rent_high_man": int(round(sale_est * ymed * 1.2 / 10000.0)),
                "n": len(m_rent_units),
            }
            out["monthly_basis"] = f"인근 월세/매매 비율 중앙값 월 {round(ymed*100,2)}% · 보증금 비율 {round(dmed*100,1)}%"
    return out


def compute_rent_market(lat, lng, prop_kind, target_area=0.0, sale_est=0, building=None, umd="", rent_trades=None, danji_id=None, similar_trades=None):
    """공동주택(연립·다세대·아파트·오피스텔) 적정 매매·전세·월세 시세 요약.

    · Tier 1(동일 단지·건물): 실제 전·월세 실거래(핀테이트 dots / 직방 동일 단지 rent_trades).
    · Tier 2(인근 단지 fallback): 거래사례비교법 + 시장추출 전세가율.
        인근 유사 단지의 (전세 평당가 ÷ 매매 평당가) 중앙값 × 대상 매매 추정가.
        월세는 인근 단지의 (월세 ÷ 매매) 수익률·보증금 비율을 적용한다.
    · Tier 3(인근 유사 주거유형 fallback): 유사 유형 전세·월세 실거래 ÷ 같은 유형 매매 실거래의 시장 전세가율.
    · 비례식 표본이 없거나 전세가율이 15% 미만·100% 초과이면 숫자를 만들지 않고 unavailable로 둔다.
    """
    if prop_kind not in ("연립·다세대", "아파트", "오피스텔"):
        return None
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        return None
    if not (lat and lng):
        return None
    area = float(target_area or 0)
    if area <= 0 and building:
        try:
            tot = float(building.get("tot_area") or 0)
            fl = float(building.get("grnd_flr") or 0)
            if tot > 0 and fl > 0:
                area = tot / fl
        except Exception:
            area = 0
    radius = 500
    pairs = []
    for rad in (500, 1000, 1500):
        dots = _fintate_rent_dots(lat, lng, prop_kind, rad) or []
        pairs = []
        for x in dots:
            d = _haversine_m(lat, lng, x["lat"], x["lon"])
            if d <= rad:
                pairs.append((d, x))
        radius = rad
        if len(pairs) >= 8:
            break
    jeonse = [x for _, x in pairs if x["monthlyRent"] <= 0 and x["deposit"] > 0]
    monthly = [x for _, x in pairs if x["monthlyRent"] > 0]
    rent_source = "국토교통부 전·월세 실거래가 (핀테이트 제공)"
    zb_used = False
    if not jeonse and not monthly and rent_trades:
        # Tier 1 — 직방 단지 전세·월세 실거래(rt-prices?dealType=rent)
        zb_j, zb_m = [], []
        for t in rent_trades:
            try:
                dtype = str(t.get("deal_type") or "")
                area_t = float(t.get("area") or 0)
                dep = _man_from_amount(t.get("deal_amount")) * 10000.0
                if area_t <= 0 or dep <= 0:
                    continue
                if dtype == "전세":
                    zb_j.append({"deposit": dep, "area": area_t, "monthlyRent": 0})
                elif dtype == "월세":
                    rent_won = float(t.get("rent_man") or 0) * 10000.0
                    if rent_won > 0:
                        zb_m.append({"deposit": dep, "area": area_t, "monthlyRent": rent_won})
            except Exception:
                continue
        if zb_j or zb_m:
            jeonse, monthly = zb_j, zb_m
            rent_source = "직방 단지 전세·월세 실거래"
            radius = 0
            zb_used = True
    # [2026.12.27.1] 전·월세 표본 다단계 fallback — 1순위(동일 단지·건물) 0건일 때만 내려간다.
    fallback_tier = 1
    ref_label = ""
    near_danjis = []
    ratio_market = None
    ratio_basis = ""
    if not jeonse and not monthly:
        # Tier 2 — 인근 유사 단지의 전세가율(전세 평당가 ÷ 매매 평당가) 중앙값 × 대상 매매 추정가.
        fallback_tier = 2
        cands = _zb_complex_ratio_candidates(lat, lng, area, sale_est, building=building, exclude_id=danji_id)
        ratio_market = _ratio_market_from_candidates(cands, sale_est, area)
        if ratio_market:
            near_danjis = [{"name": c["name"], "dist_m": c["dist_m"], "ratio_pct": round(c["ratio"] * 100, 1), "n": c.get("jeonse_n") or 0} for c in cands]
            ref_label = "참고 · 인근 단지 전세가율"
            nm = ", ".join(f"{c['name']}({c['dist_m']}m)" for c in cands[:3])
            rent_source = "직방 인근 단지 전세·매매 실거래에서 추출한 시장 전세가율 · " + nm
            ratio_basis = ratio_market.get("ratio_basis", "")
            zb_used = True
            radius = 0
    if not jeonse and not monthly and not ratio_market:
        # Tier 3 — 인근 유사 주거유형 전·월세 dots ÷ 같은 유형 매매 실거래의 시장 전세가율.
        sim_dots = _fintate_rent_dots_similar(lat, lng, prop_kind, 500) or []
        sim_rad = 500
        if not sim_dots:
            try:
                sim_dots = _fintate_rent_dots_similar(lat, lng, prop_kind, 1000) or []
            except Exception:
                sim_dots = []
            sim_rad = 1000
        if sim_dots:
            sale_samples = []
            for t in (similar_trades or []):
                if not isinstance(t, dict):
                    continue
                if float(t.get("unit_man_py") or 0) <= 0:
                    continue
                sale_samples.append(t)
            ratio_market = _similar_dot_ratio_market(sim_dots, sale_samples, prop_kind, sale_est, area, sim_rad)
            if ratio_market:
                kinds = []
                for x in sim_dots:
                    kk = x.get("_kind") or ""
                    if kk and kk not in kinds:
                        kinds.append(kk)
                kind_txt = "·".join(kinds)
                ref_label = "참고 · 인근 " + kind_txt + " 전세가율"
                rent_source = "참고 · 인근 " + kind_txt + " 전·월세 실거래 ÷ 같은 유형 매매 실거래 전세가율"
                ratio_basis = ratio_market.get("ratio_basis", "")
                fallback_tier = 3
                radius = sim_rad
                zb_used = True
    kst = time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600))
    guard_note = "인근 유사 연식·규모 비교 표본이 부족해 전·월세 시세를 산정하지 않았습니다"
    if ratio_market:
        rm_jeonse_n = int((ratio_market.get("jeonse") or {}).get("n") or 0)
        rm_monthly_n = int((ratio_market.get("monthly") or {}).get("n") or 0)
        out = {
            "available": True,
            "prop_kind": prop_kind,
            "source": rent_source,
            "radius": radius,
            "expanded": False,
            "basisTime": kst,
            "sampleN": rm_jeonse_n + rm_monthly_n,
            "jeonseN": rm_jeonse_n,
            "monthlyN": rm_monthly_n,
            "fallback_tier": fallback_tier,
            "ref_label": ref_label,
            "near_danjis": near_danjis,
            "target_area_m2": round(area, 2) if area > 0 else None,
            "target_area_pyeong": round(area / PY_SQM, 1) if area > 0 else None,
            "sale_est": int(sale_est) if sale_est else None,
            "jeonse": ratio_market.get("jeonse"),
            "monthly": ratio_market.get("monthly"),
            "jeonse_ratio_pct": ratio_market.get("jeonse_ratio_pct"),
            "ratio_basis": ratio_basis,
            "note": (
                "전세가율 방식으로 계산한 참고 시세입니다. " + ratio_basis + "를 대상 매매 추정가에 적용했습니다. "
                + (ratio_market.get("monthly_basis") + "로 월세를 계산했습니다. " if ratio_market.get("monthly_basis") else "")
                + "층·향·건물 상태·보증금 비율에 따라 달라지는 참고 시세입니다."
            ),
        }
        if out.get("jeonse") and sale_est:
            out["jeonse_ratio_pct"] = round(out["jeonse"]["amount"] * 100.0 / float(sale_est), 1)
        return out

    # Tier 1(동일 단지·건물) 또는 사용할 수 있는 비례식 표본이 없을 때
    if fallback_tier != 1:
        return {
            "available": False,
            "prop_kind": prop_kind,
            "source": rent_source,
            "radius": radius,
            "expanded": False,
            "basisTime": kst,
            "sampleN": 0, "jeonseN": 0, "monthlyN": 0,
            "fallback_tier": fallback_tier,
            "ref_label": ref_label,
            "near_danjis": near_danjis,
            "target_area_m2": round(area, 2) if area > 0 else None,
            "target_area_pyeong": round(area / PY_SQM, 1) if area > 0 else None,
            "sale_est": int(sale_est) if sale_est else None,
            "note": guard_note + ". 실거래·호가를 직접 확인해 주세요.",
        }
    if fallback_tier == 2:
        note_txt = "전월세는 인근 동일 유형 단지의 전세가율로 계산한 참고 시세입니다. "
    elif fallback_tier == 3:
        note_txt = "전월세는 인근 유사 유형 전·월세 실거래를 참고 표본으로 사용한 참고 시세입니다. "
    elif radius == 0:
        note_txt = "전월세는 이 단지 직방 전세·월세 실거래의 전용면적당 중앙값 × 대상 전용면적 기준입니다. "
    else:
        note_txt = "전월세는 반경 %dm 안 전월세 실거래의 전용면적당 중앙값 × 대상 전용면적 기준입니다. " % radius
    out = {
        "available": bool(jeonse or monthly),
        "prop_kind": prop_kind,
        "source": rent_source,
        "radius": radius,
        "expanded": (False if zb_used else (radius != 500)),
        "basisTime": kst,
        "sampleN": (len(jeonse) + len(monthly)) if zb_used else len(pairs),
        "jeonseN": len(jeonse),
        "monthlyN": len(monthly),
        "fallback_tier": fallback_tier,
        "ref_label": ref_label,
        "near_danjis": near_danjis,
        "target_area_m2": round(area, 2) if area > 0 else None,
        "target_area_pyeong": round(area / PY_SQM, 1) if area > 0 else None,
        "sale_est": int(sale_est) if sale_est else None,
        "note": (
            note_txt +
            "층·향·건물 상태·보증금 비율에 따라 달라지는 참고 시세입니다."
        ),
    }
    if jeonse and area > 0:
        ju = sorted(x["deposit"] / x["area"] for x in jeonse)
        med = _pct(ju, 0.5); q1 = _pct(ju, 0.25); q3 = _pct(ju, 0.75)
        out["jeonse"] = {
            "amount": int(round(med * area)),
            "low": int(round(q1 * area)),
            "high": int(round(q3 * area)),
            "unit_man_py": round(med * PY_SQM / 10000.0, 1),
            "n": len(jeonse),
        }
    if monthly and area > 0:
        mu = sorted(x["monthlyRent"] / x["area"] for x in monthly)
        md = sorted(x["deposit"] / x["area"] for x in monthly)
        rmed = _pct(mu, 0.5); rq1 = _pct(mu, 0.25); rq3 = _pct(mu, 0.75)
        dmed = _pct(md, 0.5)
        out["monthly"] = {
            "deposit": int(round(dmed * area)),
            "deposit_man": int(round(dmed * area / 10000.0)),
            "rent": int(round(rmed * area)),
            "rent_man": int(round(rmed * area / 10000.0)),
            "rent_low_man": int(round(rq1 * area / 10000.0)),
            "rent_high_man": int(round(rq3 * area / 10000.0)),
            "n": len(monthly),
        }
    if sale_est and out.get("jeonse"):
        try:
            out["jeonse_ratio_pct"] = round(out["jeonse"]["amount"] * 100.0 / float(sale_est), 1)
        except Exception:
            pass
    return out

def _fintate_nearby_items(lat, lng, prop_kind, umd="", target_pnu=""):
    """핀테이트 주변 dots → 이 앱의 유사거래 항목(반경 500m 이내·동일 유형만).

    · 토지·단독주택: 콘마켓 유사거래와 같이 대지면적(landArea)을 area·land_extent 로 쓴다.
    · 상업·업무: area 는 건물면적(dots.area), land_extent 는 대지면적(dots.landArea).
      집합상가는 호(구분소유) 단위 거래라 필지 전체 대지면적과 비교할 수 없어 제외한다.
    · 공시지가 배수 계산에 필요한 price_won·land_extent·deal_ymd·lat·lng 를 함께 담는다.
    """
    if prop_kind not in FINTATE_NEARBY_TYPE:
        return []
    out = []
    dots = _fintate_nearby_dots(lat, lng, prop_kind)
    multi_cands = []
    for x in dots:
        pnu = x.get("pnu") or ""
        if target_pnu and pnu == target_pnu:
            continue
        if prop_kind == "상업·업무" and (x.get("structureType") or "") == "집합":
            continue
        m = re.match(r"(\d{4})-(\d{2})-(\d{2})", str(x.get("dealDate") or ""))
        if not m:
            continue
        dist = _haversine_m(lat, lng, x.get("lat"), x.get("lon"))
        if dist is None or dist <= 1.0 or dist > FINTATE_NEARBY_RADIUS_M:
            continue
        won = float(x.get("dealAmount") or 0)
        land_area = float(x.get("landArea") or 0)
        b_area = float(x.get("area") or 0)
        if won <= 0:
            continue
        if prop_kind == "토지" and b_area > 0 and land_area > 0 and b_area < land_area * 0.9:
            # 지목 도로 등 특수 필지의 저가 지분거래(거래면적 < 대지면적) 이상치 제외
            continue
        try:
            if int(x.get("dealCount") or 0) > 1:
                multi_cands.append((dist, pnu, x.get("lat"), x.get("lon")))
        except Exception:
            pass
        jibun = _jibun_from_pnu(pnu)
        same_dong = bool(target_pnu) and len(target_pnu) == 19 and pnu[:10] == target_pnu[:10]
        if prop_kind == "상업·업무":
            area = b_area
            ext = land_area if land_area > 0 else b_area
        elif prop_kind in ("연립·다세대", "오피스텔"):
            # 호실(구분소유) 거래이므로 전용면적(area) 기준 평당가를 사용한다
            area = b_area
            ext = b_area
        else:
            ext = land_area if land_area > 0 else b_area
            area = ext
        if ext <= 0:
            continue
        name = f"{umd} {jibun}".strip() if (same_dong and umd) else (f"인근 지번 {jibun}" if jibun else "인근 필지")
        item = {
            "kind": prop_kind,
            "lat": x.get("lat"), "lng": x.get("lon"),
            "umd_nm": f"반경 {int(round(dist))}m",
            "jibun": "",
            "name": name,
            "area": area,
            "floor": "",
            "deal_amount": f"{int(round(won / 10000)):,}",
            "deal_ym": f"{m.group(1)}{m.group(2)}",
            "deal_day": m.group(3),
            "deal_ymd": m.group(0),
            "source": "핀테이트",
            "f_pnu": pnu,
            "cm_pnu": "", "cm_pid": "",
            "price_won": won, "price_py_won": 0.0,
            "land_extent": ext,
            "dist_m": round(dist, 1),
        }
        if area > 0:
            item["unit_man_py"] = int(round((won / 10000) / (area / PY_SQM)))
        out.append(item)
    # dots 는 필지마다 최신 거래 1건만 주므로, 거리가 가까운 다거래 필지는 필지 전체 거래(최근 7년)를 붙여
    # 누락된 최근 거래(예: 사직동 107-22 주변 사직동 58-22의 2023·2021년 거래)까지 비교사례에 반영한다.
    multi_cands.sort(key=lambda t: t[0])
    pick = []
    seen_m = set()
    for dist, pnu, dlat, dlon in multi_cands:
        if pnu in seen_m:
            continue
        seen_m.add(pnu)
        pick.append((dist, pnu, dlat, dlon))
        if len(pick) >= 30:
            break
    if pick:
        have = {(t.get("f_pnu"), t.get("deal_ymd"), int(round(float(t.get("price_won") or 0)))) for t in out}
        try:
            with ThreadPoolExecutor(max_workers=4) as ex:
                rows_map = dict(zip([p[1] for p in pick], ex.map(lambda p: _fintate_parcel_trades(p[1]), pick)))
        except Exception:
            rows_map = {}
        min_ymd = f"{time.localtime().tm_year - 7:04d}-01-01"
        for dist, pnu, dlat, dlon in pick:
            for row in rows_map.get(pnu) or []:
                if row.get("canceledAt"):
                    continue
                if FINTATE_KIND_BY_TYPE.get(row.get("propertyType") or "") != prop_kind:
                    continue
                dd = str(row.get("dealDate") or "")[:10]
                m2 = re.match(r"(\d{4})-(\d{2})-(\d{2})", dd)
                if not m2 or dd < min_ymd:
                    continue
                w2 = float(row.get("dealAmount") or 0)
                if w2 <= 0:
                    continue
                la = float(row.get("ledgerSiteArea") or row.get("platArea") or 0)
                ba = float(row.get("exclusiveArea") or row.get("dealArea") or row.get("totalArea") or 0)
                if (pnu, dd, int(round(w2))) in have:
                    continue
                if prop_kind == "상업·업무":
                    a2 = ba
                    e2 = la if la > 0 else ba
                elif prop_kind == "토지":
                    da = float(row.get("dealArea") or 0)
                    if da > 0 and la > 0 and da < la * 0.9:
                        continue
                    e2 = la if la > 0 else ba
                    a2 = e2
                else:
                    e2 = la if la > 0 else ba
                    a2 = e2
                if e2 <= 0:
                    continue
                jibun2 = _jibun_from_pnu(pnu)
                same_dong2 = bool(target_pnu) and len(target_pnu) == 19 and pnu[:10] == target_pnu[:10]
                name2 = f"{umd} {jibun2}".strip() if (same_dong2 and umd) else (f"인근 지번 {jibun2}" if jibun2 else "인근 필지")
                it2 = {
                    "kind": prop_kind,
                    "lat": dlat, "lng": dlon,
                    "umd_nm": f"반경 {int(round(dist))}m",
                    "jibun": "",
                    "name": name2,
                    "area": a2,
                    "floor": "" if row.get("floorNo") in (None, "") else str(row.get("floorNo")),
                    "deal_amount": f"{int(round(w2 / 10000)):,}",
                    "deal_ym": f"{m2.group(1)}{m2.group(2)}",
                    "deal_day": m2.group(3),
                    "deal_ymd": dd,
                    "source": "핀테이트",
                    "f_pnu": pnu,
                    "cm_pnu": "", "cm_pid": "",
                    "price_won": w2, "price_py_won": 0.0,
                    "land_extent": e2,
                    "dist_m": round(dist, 1),
                }
                if a2 > 0:
                    it2["unit_man_py"] = int(round((w2 / 10000) / (a2 / PY_SQM)))
                out.append(it2)
                have.add((pnu, dd, int(round(w2))))
    out.sort(key=lambda t: (float(t.get("dist_m") or 0), str(t.get("deal_ymd") or "")))
    return out


def _merge_live_similar(cm_rows, ft_items):
    """콘마켓 유사거래 + 핀테이트 주변거래 병합.

    같은 거래(pnu + 거래일 + 금액)는 핀테이트 항목만 남긴다. 콘마켓 pnu 는 매핑 id(M-…)라
    실제 PNU 가 없으므로, 거래일 + 금액 + 대지면적(반올림)이 모두 같은 거래도 중복으로 본다.
    """
    def _num(v):
        try:
            return int(round(float(v)))
        except Exception:
            return 0

    ft_rows = [t for t in (ft_items or []) if t.get("source") == "핀테이트"]
    cm_list = [t for t in (cm_rows or []) if t.get("source") == "콘마켓"]
    exact_keys = set()
    loose_keys = set()
    for t in ft_rows:
        pnu = str(t.get("f_pnu") or t.get("pnu") or "")
        ymd = str(t.get("deal_ymd") or "")
        amt = _num(t.get("price_won"))
        ext = round(float(t.get("land_extent") or 0), 1)
        if not ymd or amt <= 0:
            continue
        if len(pnu) == 19 and pnu.isdigit():
            exact_keys.add((pnu, ymd, amt))
        loose_keys.add((ymd, amt, ext))
    merged = list(ft_rows)
    for t in cm_list:
        pnu = str(t.get("cm_pnu") or "")
        ymd = str(t.get("deal_ymd") or "")
        amt = _num(t.get("price_won"))
        ext = round(float(t.get("land_extent") or 0), 1)
        if len(pnu) == 19 and pnu.isdigit() and (pnu, ymd, amt) in exact_keys:
            continue
        if ymd and amt > 0 and (ymd, amt, ext) in loose_keys:
            continue
        merged.append(t)
    merged.sort(key=lambda t: (float(t.get("dist_m") or 0), str(t.get("deal_ymd") or "")))
    return merged


def _live_parcel_key(t):
    """유사거래 항목의 필지 식별 키(주소 지번 우선, 없으면 PNU·콘마켓 id)."""
    nm = str(t.get("name") or "")
    m = re.search(r"([가-힣]+(?:동|읍|면|리))\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", nm)
    if m:
        bun = str(int(m.group(3)))
        ji = str(int(m.group(4))) if m.group(4) else ""
        return ("addr", m.group(1), "산" if m.group(2) else "", bun, ji)
    fp = str(t.get("f_pnu") or "")
    if len(fp) == 19 and fp.isdigit():
        return ("pnu", fp)
    cp = str(t.get("cm_pnu") or t.get("cm_pid") or "")
    return ("id", cp or nm)


def _pick_near_live(rows, n=5):
    """가까운 순 n건. 같은 필지에 거래가 여러 건이면 가장 최근 거래 하나만 남긴다.

    예: 콘마켓엔 사직동 98-11 의 2009년 거래만 있고 핀테이트엔 2024-07-16 26억이 있을 때
    2009년 거래 대신 2024년 거래를 보여 준다(같은 필지라 중복 사례가 된다).
    """
    best = {}
    order = []
    for t in rows or []:
        k = _live_parcel_key(t)
        if k not in best:
            best[k] = t
            order.append(k)
        elif str(t.get("deal_ymd") or "") > str(best[k].get("deal_ymd") or ""):
            best[k] = t
    out = [best[k] for k in order[:n]]
    out.sort(key=lambda t: (float(t.get("dist_m") or 0), str(t.get("deal_ymd") or "")))
    return out


def _live_apt_similar_real(danji_items, lat: float, lng: float, exclude_id=None, max_danjis: int = 3):
    """가까운 아파트 단지 3곳의 실제 최근 실거래(직방)를 유사거래 카드로 만든다."""
    out = []
    if not danji_items:
        return out
    cands = [
        it for it in danji_items
        if (it.get("real_type") or "아파트") == "아파트"
        and it.get("_dist", 99.0) <= 1.5
        and it.get("id") != exclude_id
    ]
    for it in cands[:max_danjis]:
        rts = zigbang_rt_prices(it.get("id"), "sales", 2)
        got = 0
        for rt in rts:
            if rt.get("rtDealType", "sales") != "sales" or rt.get("isCancellation"):
                continue
            item = _zb_trade_item(rt, {"name": it.get("name") or "", "local3": "", "bunji": ""})
            item["umd_nm"] = f"반경 {int(round(it.get('_dist', 0) * 1000))}m"
            out.append(item)
            got += 1
            if got >= 2:
                break
    return out


def _merge_exact_trades(live, local, prop_kind: str, limit: int = 20):
    merged = []
    seen = set()

    def sig(t):
        amt = re.sub(r"[^\d]", "", str(t.get("deal_amount") or ""))
        day = str(t.get("deal_day") or "").zfill(2)
        return (t.get("deal_ym"), day, amt, str(t.get("floor") or ""))

    for t in list(live) + list(local):
        if prop_kind and t.get("kind") and t.get("kind") != prop_kind:
            continue
        s = sig(t)
        if s in seen:
            continue
        seen.add(s)
        merged.append(t)
    merged.sort(
        key=lambda t: (str(t.get("deal_ym") or ""), str(t.get("deal_day") or "").zfill(2)), reverse=True
    )
    return merged[:limit]


def _period_of(items):
    yms = sorted({str(t.get("deal_ym")) for t in items if t.get("deal_ym") and str(t.get("deal_ym")).isdigit() and len(str(t.get("deal_ym"))) == 6})
    if not yms:
        return "", "", "", 0
    first, last = yms[0], yms[-1]
    text = f"{first[:4]}.{first[4:6]}~{last[:4]}.{last[4:6]}"
    return text, first[:4], last[:4], int(last[:4]) - int(first[:4]) + 1


def augment_with_live_trades(ctx, pnu, lat, lng, land=None, umd="", hint_kind="", danji_items=None, building=None):
    """로컬(사직동·동래구·평산동) 실거래에 전국 실시간(직방 아파트 실거래·콘마켓 유사거래)을 결합한다."""
    meta = dict(ctx.get("trades_meta") or {})
    prop_kind = ctx.get("prop_kind") or ""
    local_exact = ctx.get("exact_trades") or []
    local_similar = ctx.get("similar_db") or []
    nearby = ctx.get("nearby_trades") or []
    umd = umd or meta.get("umd") or ""
    basis = meta.get("basis") or ""
    if not basis and prop_kind and building:
        mp = (building or {}).get("main_purps") or ""
        if mp and classify_main_purps(mp) == prop_kind:
            basis = f"건축물대장 주용도({mp})"
    # 주용도가 '공동주택'·'업무시설'처럼 뭉뚱그려진 건물은 층별 주용도로 연립·다세대/오피스텔을 가른다
    prop_kind, refine_basis = _refine_prop_kind_by_floors(prop_kind, building, pnu)
    if refine_basis:
        basis = refine_basis
    live_meta = {}
    danji = None
    danji_id = None

    # 1) 직방: PNU → 아파트 단지 → 실거래
    if prop_kind in ("", "아파트"):
        danji_id = zigbang_danji_by_pnu(pnu)
    if danji_id:
        danji = zigbang_danji_detail_cached(danji_id)
        live_meta["danji_id"] = danji_id
        live_meta["danji_name"] = (danji or {}).get("name") or ""
    live_exact = []
    live_rent_exact = []
    if danji_id and prop_kind in ("", "아파트"):
        if not prop_kind:
            prop_kind = "아파트"
            basis = "직방 단지 매칭(지번 PNU)"
        rts = zigbang_rt_prices(danji_id, "sales", 30)
        live_exact = [
            _zb_trade_item(rt, danji or {})
            for rt in rts
            if rt.get("rtDealType", "sales") == "sales" and not rt.get("isCancellation")
        ]
        # [2026.12.26.6] 직방 전세·월세 실거래(dealType=rent) — 실거래/매물 탭 전체·매매·전세·월세 필터용
        try:
            rts_rent = zigbang_rt_prices(danji_id, "rent", 30) or []
            live_rent_exact = [
                _zb_trade_item(rt, danji or {})
                for rt in rts_rent
                if str(rt.get("rtDealType") or "").strip().lower() in ("charter", "rent") and not rt.get("isCancellation")
            ]
        except Exception:
            live_rent_exact = []

    # 2) 유형을 알 수 없을 때 토지이음 지목으로 추정
    if not prop_kind:
        jimok = (land or {}).get("jimok") or ""
        if jimok and jimok != "대":
            prop_kind = "토지"
            basis = f"토지이음 지목({jimok}) 기준"
        elif jimok == "대":
            # [2026.12.27.3] 건축물대장이 없거나 건물 면적·층수가 0인 나대지는 '상업·업무'가 아닌 '토지'로 분류한다.
            if _is_vacant_land_building(building):
                prop_kind = "토지"
                basis = "토지이음 지목(대) · 건축물대장 없음(나대지) 기준"
            else:
                prop_kind = "상업·업무"
                basis = "지목(대) 기준 · 건축물대장 미확인"
        elif hint_kind:
            prop_kind = hint_kind
            basis = "검색 힌트 기준"

    # 2.5) 핀테이트: 전국 필지 실거래 (국토부 토지·상업·업무·단독·연립·오피스텔 원본을 필지에 매칭)
    fintate_exact = []
    fintate_prior = []
    fintate_kinds = ("상업·업무", "토지", "단독주택", "공장·창고", "연립·다세대", "오피스텔")
    if (
        isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()
        and prop_kind in fintate_kinds
    ):
        f_jibun = _jibun_from_pnu(pnu)
        f_all = []
        for row in _fintate_parcel_trades(pnu):
            item = _fintate_trade_item(row, umd, f_jibun)
            if item:
                f_all.append(item)
        same = [t for t in f_all if t["kind"] == prop_kind]
        if prop_kind == "토지":
            fintate_exact = same
        elif prop_kind in ("상업·업무", "단독주택", "공장·창고"):
            # 대지 필지: 상업·업무(또는 단독주택/공장·창고) 거래가 없으면 같은 필지의 토지(대지) 거래로 보완한다
            fintate_exact = same if same else [t for t in f_all if t["kind"] == "토지"]
        else:
            # 연립·다세대 / 오피스텔: 한 필지에 두 유형이 섞여 내려오므로 현재 유형 행만 쓴다(예: 사직동 112-4)
            fintate_exact = same
        # 신축 등으로 현재 건물 유형이 바뀐 필지(예: 상수동 325-10 — 1994년 다가구 → 2026년 연립·다세대 신축)는
        # 같은 필지의 다른 유형 과거 거래를 '참고 · 이전 건물' 배지로만 실거래에 함께 보여 준다.
        # (추정가 산정 표본에서는 compute_valuation 에서 반드시 제외)
        if prop_kind:
            used_keys = {(str(t.get("deal_ymd") or ""), str(t.get("deal_amount") or ""), str(t.get("floor") or "")) for t in fintate_exact}
            for t in f_all:
                k = (str(t.get("deal_ymd") or ""), str(t.get("deal_amount") or ""), str(t.get("floor") or ""))
                if k in used_keys or t in fintate_exact:
                    continue
                tt = dict(t)
                tt["prev_building"] = True
                tt["prev_kind"] = t.get("kind") or ""
                tt["kind"] = prop_kind
                fintate_prior.append(tt)

    # 2.6) 아파트 평형별 추정가 확대용 — 국토부 실거래(10년) + 핀테이트 필지거래(전체 기간) + 직방 단지 전체 평형
    #      (최근 20건 컷에 갇히지 않고 단지에 존재하는 모든 전용면적 평형을 잡기 위함)
    apt_full_trades = []
    apt_area_types = None
    if prop_kind == "아파트":
        apt_full_trades.extend(ctx.get("all_exact_trades") or [])
        if isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit():
            try:
                fj = _jibun_from_pnu(pnu)
                for row in _fintate_parcel_trades(pnu):
                    item = _fintate_trade_item(row, umd, fj)
                    if item and item.get("kind") == "아파트":
                        apt_full_trades.append(item)
            except Exception:
                pass
        if danji_id:
            try:
                zb = zigbang_rt_prices_full(danji_id, "sales", 100)
                if zb.get("areaInfos"):
                    apt_area_types = zb["areaInfos"]
                for rt in (zb.get("data") or []):
                    if rt.get("rtDealType", "sales") == "sales" and not rt.get("isCancellation"):
                        apt_full_trades.append(_zb_trade_item(rt, danji or {}))
            except Exception:
                pass

    # 3) 콘마켓: 전국 토지·상업·업무 유사거래 (필지 반경 500m)
    #   핀테이트 주변 실거래(3.5)는 시간을 아끼려고 이 콘마켓 조회와 동시에(스레드) 받아 둔다.
    cm_exact = []
    cm_similar = []
    ft_future = None
    ft_pool = None
    if (
        isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()
        and lat is not None and lng is not None
        and prop_kind in FINTATE_NEARBY_TYPE
    ):
        try:
            ft_pool = ThreadPoolExecutor(max_workers=1)
            ft_future = ft_pool.submit(_fintate_nearby_items, lat, lng, prop_kind, umd, pnu)
        except Exception:
            ft_future = None
    if (
        isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()
        and lat is not None and lng is not None
        and prop_kind in ("상업·업무", "토지", "단독주택", "공장·창고")
    ):
        icon = CM_ICON_BY_KIND.get(prop_kind, "all")
        rows = _cm_fetch_similar(pnu, lat, lng, icon, 500, 50)

        def _kind_of(r):
            return CM_KIND_BY_ICON.get(r.get("icon_type") or "", "기타")

        def _is_own_parcel(r):
            rp = str(r.get("pnu") or "").strip()
            if pnu and rp and rp == str(pnu).strip():
                return True
            return float(r.get("distance_m") or 0) == 0

        own_rows = [
            r for r in rows
            if _is_own_parcel(r) and (not prop_kind or _kind_of(r) == prop_kind)
        ]
        sim_rows = [
            r for r in rows
            if (not _is_own_parcel(r)) and (not prop_kind or _kind_of(r) == prop_kind)
        ]
        sim_rows.sort(key=lambda r: float(r.get("distance_m") or 0))

        # 주소가 있는 건물·필지(19자리 pnu 또는 N- 매핑 id)는 가까운 6건만 주소를 붙인다
        def _pid_of(r):
            p = str(r.get("pnu") or "")
            if len(p) == 19 and p.isdigit():
                return p
            return str(r.get("pk_build_mapper_group") or p)

        addrs = {}
        addr_rows = own_rows + sim_rows[:20]
        if len(sim_rows) > 20:
            # 가까운 20건 밖의 최신 거래에도 주소를 붙인다(유사거래 탭에 최신 거래를 함께 보여 주므로)
            seen_ids = {id(r) for r in addr_rows}
            recent_rows = sorted(
                sim_rows,
                key=lambda r: (str(r.get("deal_ymd") or ""), -float(r.get("distance_m") or 0)),
                reverse=True,
            )[:8]
            for r in recent_rows:
                if id(r) not in seen_ids:
                    seen_ids.add(id(r))
                    addr_rows.append(r)
        targets = []
        for r in addr_rows:
            t = _pid_of(r)
            if t and t not in targets:
                targets.append(t)
        if targets:
            try:
                with ThreadPoolExecutor(max_workers=6) as ex:
                    for t, a in zip(targets, ex.map(lambda t: _cm_parcel_address(t), targets)):
                        if a:
                            addrs[t] = a
            except Exception:
                pass
        # 주소 조회가 실패한 19자리 PNU 필지는 같은 법정동 코드의 다른 지번에서 동 이름을 빌려 표기한다
        bcode_umd = {}
        for r in addr_rows:
            p = str(r.get("pnu") or "")
            a = addrs.get(_pid_of(r)) or ""
            if a and len(p) == 19 and p.isdigit():
                um = extract_umd(a)
                if um:
                    bcode_umd.setdefault(p[:10], um)
        for r in addr_rows:
            t = _pid_of(r)
            p = str(r.get("pnu") or "")
            if t and t not in addrs and len(p) == 19 and p.isdigit():
                um = umd if (pnu and p[:10] == pnu[:10]) else bcode_umd.get(p[:10], "")
                if um:
                    bun = str(int(p[11:15]))
                    ji = str(int(p[15:19]))
                    addrs[t] = f"{um} {bun}-{ji}" if ji != "0" else f"{um} {bun}"

        cm_exact = []
        for r in own_rows:
            cm_exact.append(_cm_row_item(r, umd, addrs.get(_pid_of(r), "")))
        cm_similar = []
        for r in sim_rows:
            dist = int(round(float(r.get("distance_m") or 0)))
            cm_similar.append(_cm_row_item(r, f"반경 {dist}m", addrs.get(_pid_of(r), "")))

    # 3.5) 핀테이트 주변 실거래 (반경 500m·같은 유형) — 콘마켓 similar-transactions 누락 보강
    #   · 예: 사직동 98-8 조회 시 콘마켓에 없는 사직동 98-11(2024-07-16 26억)이 잡힌다.
    #   · 실패·429 면 빈 목록 → 콘마켓 결과만 그대로 쓰는 안전 폴백.
    ft_similar = []
    if ft_future is not None:
        try:
            ft_similar = ft_future.result(timeout=3.0) or []
        except Exception:
            ft_similar = []
    if ft_pool is not None:
        try:
            ft_pool.shutdown(wait=False)
        except Exception:
            pass
    ft_had = bool(ft_similar)
    cm_had = bool(cm_similar)
    if ft_similar or cm_similar:
        # pnu + 거래일 + 금액 기준 중복 제거(콘마켓은 매핑 id라 거래일+금액+대지면적으로 대조) 후 거리순
        cm_similar = _merge_live_similar(cm_similar, ft_similar)

    # 4) 정확 거래(이 필지)
    if prop_kind == "아파트":
        exact_sales = _merge_exact_trades(live_exact, local_exact, prop_kind)
        if live_rent_exact:
            # 전세·월세는 추정가 표본에서 자동 제외(prep)되고, 매매 최신 20건 자리를 빼앗지 않도록 뒤에 붙인다
            rent_exact = _merge_exact_trades(live_rent_exact, [], prop_kind, limit=30)
            exact = list(exact_sales) + list(rent_exact)
        else:
            exact = exact_sales
    elif prop_kind in ("상업·업무", "토지", "단독주택", "공장·창고", "연립·다세대", "오피스텔"):
        local_k = [t for t in local_exact if (t.get("kind") or "") == prop_kind]
        if fintate_exact:
            f_kinds = {t.get("kind") for t in fintate_exact}
            merge_kind = prop_kind if f_kinds == {prop_kind} else ""
            exact = _merge_exact_trades(fintate_exact, local_k, merge_kind)
            if exact:
                # 국토부 원본 기반 필지 거래(핀테이트)가 있으면 콘마켓 자체 거래는 중복·저신뢰라 쓰지 않는다
                cm_exact = []
            elif cm_exact:
                exact = _merge_exact_trades(cm_exact, [], prop_kind)
        else:
            exact = _merge_exact_trades([], local_k, prop_kind)
            if exact:
                # 로컬 10년 자료가 이미 있으면 콘마켓 자체 거래는 중복·저신뢰라 쓰지 않는다
                cm_exact = []
            elif cm_exact:
                exact = _merge_exact_trades(cm_exact, [], prop_kind)
    else:
        exact = _merge_exact_trades([], local_exact, "")

    # 4.5) 같은 필지의 이전 건물(유형 불일치) 실거래 — 참고 표시용으로만 덧붙인다(추정가 표본 제외)
    if fintate_prior:
        have = {(str(t.get("deal_ymd") or ""), str(t.get("deal_amount") or ""), str(t.get("floor") or "")) for t in exact}
        extra = [t for t in fintate_prior if (str(t.get("deal_ymd") or ""), str(t.get("deal_amount") or ""), str(t.get("floor") or "")) not in have]
        if extra:
            extra.sort(key=lambda t: str(t.get("deal_ymd") or ""), reverse=True)
            exact = list(exact) + extra

    # 5) 유사거래
    nearby = [t for t in nearby if (not prop_kind or not t.get("kind") or t.get("kind") == prop_kind)]
    apt_live = []
    if prop_kind == "아파트":
        if lat is not None and lng is not None and danji_items is None:
            danji_items = _zigbang_on_danjis(lat, lng)
        if danji_items:
            apt_live = _live_apt_similar_real(danji_items, lat or 0, lng or 0, exclude_id=danji_id) + \
                _live_similar_from_danjis(danji_items, lat or 0, lng or 0, limit=10, exclude_id=danji_id)
    base_sim = [t for t in local_similar if (not prop_kind or (t.get("kind") or "") == prop_kind or prop_kind == "아파트")]
    if prop_kind == "아파트":
        similar = apt_live[:12] + base_sim[:8]
    elif cm_similar:
        if base_sim:
            # 같은 필지에 여러 거래가 보였을 때는 최신 거래를 앞세워 가까운 5건을 채운다
            near_live = _pick_near_live(cm_similar, 5) if ft_had else cm_similar[:5]
            similar = base_sim[:15] + near_live
        else:
            # 가까운 12건 + 최신 8건(중복 제거). 거리순·최신순 정렬 어느 쪽으로도 볼 수 있게 한다.
            near_rows = cm_similar[:12]
            seen_k = {(t.get("f_pnu") or t.get("cm_pnu"), t.get("deal_ymd"), t.get("deal_amount"), t.get("dist_m")) for t in near_rows}
            recent_rows = sorted(
                cm_similar,
                key=lambda t: (str(t.get("deal_ymd") or ""), -float(t.get("dist_m") or 0)),
                reverse=True,
            )
            similar = list(near_rows)
            for t in recent_rows:
                if len(similar) >= 20:
                    break
                k = (t.get("f_pnu") or t.get("cm_pnu"), t.get("deal_ymd"), t.get("deal_amount"), t.get("dist_m"))
                if k not in seen_k:
                    seen_k.add(k)
                    similar.append(t)
    else:
        similar = base_sim[:20]

    # 5.5) 공동주택(아파트·연립·다세대·오피스텔) 주변 전·월세 실거래를 유사거래에 합친다
    #      → 유사거래 탭의 전체 · 매매 · 전세 · 월세 필터가 실제로 동작한다.
    rent_sim = []
    if prop_kind in ("아파트", "연립·다세대", "오피스텔") and lat is not None and lng is not None:
        try:
            rent_sim = _fintate_rent_similar_items(lat, lng, prop_kind, umd=umd, target_pnu=pnu, limit=10, danji_id=danji_id) or []
        except Exception:
            rent_sim = []
    if rent_sim:
        similar = list(similar) + rent_sim

    # 6) 출처·기간 메타 (정직하게)
    local_present = bool(local_exact or base_sim)
    src_parts = []
    if local_present or local_exact:
        src_parts.append("국토교통부 실거래가")
    if exact and any(t.get("source") == "직방" for t in exact):
        src_parts.append("직방 실시간 실거래")
    if exact and any(t.get("source") == "핀테이트" for t in exact):
        src_parts.append("핀테이트 실시간 필지거래(국토부 원본)")
    if exact and any(t.get("source") == "콘마켓" for t in exact):
        src_parts.append("콘마켓 실시간 거래")
    if not src_parts:
        src_parts.append("직방·콘마켓 실시간 조회")
    source = " + ".join(dict.fromkeys(src_parts))
    kind_label = prop_kind or "아파트·상업·업무"

    calc_period, calc_first, calc_last, calc_years = _period_of(exact)
    if local_present and meta.get("period_text"):
        period_text = meta.get("period_text")
        first_year = meta.get("first_year") or calc_first
        last_year = meta.get("last_year") or calc_last
        years = meta.get("years") or calc_years
    else:
        period_text, first_year, last_year, years = calc_period, calc_first, calc_last, 0

    if exact:
        empty_note = ""
    elif prop_kind == "아파트":
        empty_note = "이 아파트 단지의 실거래 이력이 없습니다" if danji_id else "이 필지는 아파트 단지로 확인되지 않았습니다"
    elif prop_kind == "상업·업무":
        empty_note = "이 필지의 상업·업무 실거래는 공개 조회에서 확인되지 않았습니다. 아래 유사거래·매물을 참고하세요"
    elif prop_kind == "토지":
        empty_note = "이 필지의 토지 실거래는 공개 조회에서 확인되지 않았습니다. 아래 유사거래를 참고하세요"
    elif prop_kind == "단독주택":
        empty_note = "이 필지의 단독주택 실거래는 공개 조회에서 확인되지 않았습니다. 아래 유사거래를 참고하세요"
    elif prop_kind == "공장·창고":
        empty_note = "이 필지의 공장·창고 실거래는 공개 조회에서 확인되지 않았습니다. 아래 유사거래를 참고하세요"
    elif prop_kind == "연립·다세대":
        empty_note = "이 필지의 연립·다세대 실거래는 공개 조회에서 확인되지 않았습니다. 아래 유사거래를 참고하세요"
    elif prop_kind == "오피스텔":
        empty_note = "이 필지의 오피스텔 실거래는 공개 조회에서 확인되지 않았습니다. 아래 유사거래를 참고하세요"
    else:
        empty_note = "이 필지의 실거래 이력이 없습니다"

    note_parts = []
    if any(t.get("source") in ("직방", "핀테이트") for t in exact) or local_exact:
        note_parts.append("국토교통부 실거래가공개시스템 신고 기준 · 해제(취소) 거래 제외")
    if any(t.get("source") == "직방" for t in exact):
        note_parts.append("직방 실시간 조회 · 조회 시점에 따라 달라질 수 있음")
    if any(str(t.get("deal_type") or "") in ("전세", "월세") for t in exact):
        note_parts.append("직방 단지 전세·월세 실거래 포함(전체·매매·전세·월세 필터로 구분)")
    if any(t.get("source") == "핀테이트" for t in exact):
        note_parts.append("국토교통부 실거래가 원본을 핀테이트가 필지 특성(면적·지목·용도지역 등)으로 매칭")
    if any(t.get("source") == "콘마켓" for t in exact):
        kind_txt = prop_kind or ""
        note_parts.append(
            (f"콘마켓 공개 API 기준 · 국토부 {kind_txt} 실거래 일부 누락 가능" if kind_txt else "콘마켓 공개 API 기준 · 국토부 실거래 일부 누락 가능")
            + " · 오래된 거래가 섞여 있을 수 있음"
        )
    elif cm_similar and prop_kind in ("토지", "상업·업무", "단독주택", "공장·창고"):
        if ft_had and cm_had:
            lead = "아래 유사거래는 콘마켓·핀테이트 공개 API 기준 · 국토부 "
        elif ft_had:
            lead = "핀테이트 공개 API 기준 · 국토부 "
        else:
            lead = "아래 유사거래는 콘마켓 공개 API 기준 · 국토부 " if fintate_exact else "콘마켓 공개 API 기준 · 국토부 "
        note_parts.append(f"{lead}{prop_kind} 실거래 일부 누락 가능")
    if prop_kind == "상업·업무" and not local_exact and not fintate_exact:
        note_parts.append("국토부 상업·업무 실거래는 지번이 대부분 마스킹되어 필지 일치 거래가 적을 수 있습니다")
    prev_building_n = sum(1 for t in exact if isinstance(t, dict) and t.get("prev_building"))
    if prev_building_n:
        note_parts.append("같은 필지의 이전 건물(현재 유형과 다른 과거 건물) 실거래는 '참고 · 이전 건물'로 표시하며 추정가 산정 표본에서 제외합니다")
    if not note_parts:
        note_parts.append("실시간 공개 자료 기준 · 조회 시점에 따라 달라질 수 있음")

    new_meta = dict(meta)
    new_meta.update({
        "source": source,
        "kind_label": kind_label,
        "period_text": period_text,
        "first_year": first_year,
        "last_year": last_year,
        "years": years,
        "prop_kind": prop_kind,
        "basis": basis,
        "empty_note": empty_note,
        "note": "※ " + " · ".join(note_parts),
        "live": bool(danji_id or cm_similar or cm_exact or fintate_exact),
        "prev_building_count": prev_building_n,
        "fetched": time.strftime("%Y-%m-%d"),
    })

    # 유사거래 출처 (실제로 화면에 실린 항목 기준으로 정직하게)
    sim_src = []
    sim_period, _, _, _ = _period_of(similar)
    sim_has_cm = any(t.get("source") == "콘마켓" for t in similar)
    sim_has_ft = any(t.get("source") == "핀테이트" for t in similar)
    sim_has_rent = any(t.get("deal_type") in ("전세", "월세") for t in similar)
    sim_has_rent_ft = any(t.get("deal_type") in ("전세", "월세") and t.get("source") == "핀테이트" for t in similar)
    if prop_kind == "아파트" and apt_live:
        sim_src.append("직방 실시간 단지 시세·인근 단지 실거래")
    if sim_has_cm:
        sim_src.append("콘마켓 실시간 유사거래(반경 500m)")
    if sim_has_ft:
        sim_src.append("핀테이트 실시간 주변거래(반경 500m)")
    if sim_has_rent_ft:
        sim_src.append("국토교통부 전·월세 실거래(핀테이트·반경 500m)")
    rent_ref_labels = []
    for t in similar:
        rl = t.get("ref_label")
        if rl and rl not in rent_ref_labels:
            rent_ref_labels.append(rl)
    if rent_ref_labels:
        sim_src.append(" + ".join(rent_ref_labels) + " 전·월세")
    if base_sim:
        sim_src.append("국토교통부 실거래가")
    similar_meta = {
        "source": " + ".join(dict.fromkeys(sim_src)),
        "period": sim_period,
        "count": len(similar),
    }
    if sim_has_cm or sim_has_ft:
        kind_txt = prop_kind or "토지·상업·업무"
        if sim_has_cm and sim_has_ft:
            similar_meta["note"] = f"콘마켓 공개 API + 핀테이트 주변거래 보강 · 국토부 {kind_txt} 실거래"
        elif sim_has_ft:
            similar_meta["note"] = f"핀테이트 공개 API 기준(반경 500m) · 국토부 {kind_txt} 실거래"
        else:
            similar_meta["note"] = f"콘마켓 공개 API 기준 · 국토부 {kind_txt} 실거래 일부 누락 가능"
    if sim_has_rent:
        base_note = similar_meta.get("note") or f"핀테이트 공개 API 기준(반경 500m) · 국토부 {prop_kind} 실거래"
        similar_meta["note"] = base_note + " + 전·월세 실거래" + ((" (" + " · ".join(rent_ref_labels) + ")") if rent_ref_labels else "")

    return {
        "prop_kind": prop_kind,
        "exact_trades": exact,
        "nearby_trades": nearby,
        "similar_trades": similar,
        "trades_meta": new_meta,
        "similar_meta": similar_meta,
        "danji": danji,
        "basis": basis,
        "cm_rows": cm_similar,
        "apt_full_trades": apt_full_trades,
        "apt_area_types": apt_area_types,
        "rent_trades": live_rent_exact,
        "danji_id": danji_id,
    }


# ---------------------------------------------------------------------------
# 추정가 (참고 추정치) — 공시지가 배수 비교 방식 / 아파트 실거래 중앙값
#   100% 실제 자료: 대상 공시지가(토지이음) + 거래 당시 공시지가(토지이음 연도별)
#   + 콘마켓 실거래(반경 500m, 동일 유형) / 직방·국토부 아파트 실거래
# ---------------------------------------------------------------------------
JIGA_TTL_SEC = 30 * 86400
PY_SQM = 3.305785


def _pct(sorted_vals, p: float):
    """정렬된 값 목록의 백분위수 (선형 보간)."""
    n = len(sorted_vals)
    if n == 0:
        return 0.0
    if n == 1:
        return float(sorted_vals[0])
    k = (n - 1) * p
    lo = int(math.floor(k))
    hi = int(math.ceil(k))
    if lo == hi:
        return float(sorted_vals[lo])
    return float(sorted_vals[lo]) * (hi - k) + float(sorted_vals[hi]) * (k - lo)


# ---- 공시지가 배수 추정가: 비교사례 필터·가중 규칙 (응답 note에 그대로 설명) ----
#  · 최근 7년 거래를 먼저 쓰고, 3건 미만이면 10년 → 전체로 단계적으로 넓힌다.
#  · 최신 거래부터 최대 30건까지 공시지가를 조회한다(콘마켓 API 상한 50건).
#  · 급지(공시지가 수준)가 대상의 0.5~2.0배를 벗어난 이질 사례는 뺀다(3건 미만이면 완화).
#  · 배수 0.6~12.0 밖 이상치, 10㎡ 미만·2,000만원 미만(지분·잔여지 등) 특수거래는 뺀다.
#  · 시간 가중치 = 0.5^(경과연수/5년) → 가중 중앙값(누적 가중치 50% 도달 값)을 쓴다.
VAL_RECENT_YEARS = 7.0
VAL_WIDEN_YEARS = 10.0
VAL_MAX_PROBE = 30
VAL_MIN_GRADE_N = 3
VAL_GRADE_LO, VAL_GRADE_HI = 0.5, 2.0
VAL_RATIO_LO, VAL_RATIO_HI = 0.6, 12.0
VAL_MIN_AREA_M2 = 10.0
VAL_MIN_PRICE_WON = 20_000_000
VAL_HALF_LIFE_YEARS = 5.0


def _ratio_floor(prop_kind: str, land) -> float:
    """유형·지목별 공시지가 배수 하한선 (도심 건물·대지는 지분·특수거래 차단, 임야·농지는 저가 거래 허용)."""
    if prop_kind in ("상업·업무", "단독주택"):
        return 0.9
    if prop_kind == "공장·창고":
        return 0.8
    if prop_kind == "토지":
        jm = str((land or {}).get("jimok") or "").strip()
        if jm in ("대", "잡종지", "공장용지", "창고용지", "주유소용지", "주차장"):
            return 0.8
        return 0.5
    return VAL_RATIO_LO


def _weighted_pct(pairs, p: float):
    """가중 백분위수: (값, 가중치) 목록을 값 오름차순으로 누적해 가중치가 p에 처음 도달하는 값."""
    ps = sorted(pairs, key=lambda x: x[0])
    tot = sum(w for _, w in ps)
    if not ps or tot <= 0:
        return 0.0
    target = tot * p
    acc = 0.0
    for v, w in ps:
        acc += w
        if acc >= target:
            return float(v)
    return float(ps[-1][0])


def _fetch_eum_jiga_rows(pnu: str):
    """토지이음 연도별 개별공시지가: [{ym: '2026/01', won: 3301000}, ...] 연도 오름차순."""
    rows = []
    try:
        r = requests.get(
            "https://www.eum.go.kr/web/ar/lu/luLandDetYearAjax.jsp",
            params={"pnu": pnu},
            headers={
                "User-Agent": "Mozilla/5.0",
                "Referer": "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp",
            },
            timeout=3.5,
        )
        if r.status_code == 200:
            for ym_raw, p_raw in re.findall(r"<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>", r.text, re.S):
                ym_clean = re.sub(r"<[^>]+>|\s+", " ", ym_raw).strip()
                p_digits = re.sub(r"[^\d]", "", p_raw)
                if ym_clean and p_digits:
                    rows.append({"ym": ym_clean, "won": int(p_digits)})
    except Exception:
        return []
    rows.sort(key=lambda x: x["ym"])
    return rows


def _jiga_rows_cached(pnu: str):
    """PNU별 연도별 개별공시지가 (cache.db live_cache 30일 캐시)."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return []
    key = f"eum_jiga:{pnu}"
    hit = _cache_read(key, JIGA_TTL_SEC)
    if hit is not None:
        return hit.get("rows") or []
    rows = _fetch_eum_jiga_rows(pnu)
    if rows:
        _cache_write(key, {"rows": rows})
    return rows


def _fintate_land_fallback(pnu: str):
    """토지이음 luLandDet.jsp 장애(코드:-1 등) 시 핀테이트(공적자료 기반 캐시)로 토지 기본·이용계획 보완."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return {}
    try:
        d = _fintate_parcel_detail(pnu) or {}
    except Exception:
        return {}
    land = d.get("land") or {}
    blds = d.get("buildings") or []
    addr = ""
    if blds and isinstance(blds[0], dict):
        addr = blds[0].get("jibunAddress") or blds[0].get("roadAddress") or ""
    marks1, marks2 = [], []
    for item in (d.get("landUsePlan") or []):
        if not isinstance(item, dict):
            continue
        zn = (item.get("zoneName") or "").strip()
        if not zn:
            continue
        cf = (item.get("conflict") or "").strip()
        lbl = f"{zn} ({cf})" if cf and cf not in zn else zn
        if item.get("nationalPlanAct"):
            marks1.append(lbl)
        else:
            marks2.append(lbl)
    zone_raw = (land.get("zone1") or "").strip()
    if zone_raw == "지정되지않음":
        zone_raw = ""
    zone = _canonical_zone(*(marks1 + ([zone_raw] if zone_raw else []))) or zone_raw or None
    def _to_float(v):
        try:
            return float(str(v).replace(",", "").strip()) if v not in (None, "") else 0.0
        except Exception:
            return 0.0
    area_v = _to_float(land.get("area"))
    price_v = _to_float(land.get("officialPrice"))
    price_yr = str(land.get("priceYear") or "").strip()
    return {
        "loc": addr or None,
        "jimok": (land.get("jimok") or "").strip() or None,
        "area": area_v if area_v > 0 else None,
        "zone": zone,
        "road_side": (land.get("roadSide") or "").strip() or None,
        "official_won": int(price_v) if price_v > 0 else None,
        "official_ym": f"{price_yr}/01" if price_yr else "",
        "land_use_zones": marks1,
        "other_laws": marks2,
        "from_fintate": True,
    }


def _eum_basic_cached(pnu: str):
    """PNU만으로 토지이음에서 면적·최신 공시지가를 확인한다 (30일 캐시, 실패 시 핀테이트 백업)."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return {}
    key = f"eum_basic:{pnu}"
    hit = _cache_read(key, JIGA_TTL_SEC)
    if hit is not None and hit.get("area") and hit.get("official_won"):
        return hit
    out = {}
    try:
        params = {
            "mode": "search",
            "selSido": pnu[:2], "selSgg": pnu[2:5], "selUmd": pnu[5:8], "selRi": pnu[8:10],
            "landGbn": pnu[10], "bobn": pnu[11:15], "bubn": pnu[15:19],
            "pnu": pnu, "isNoScr": "script",
        }
        r = requests.get(
            "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp",
            params=params,
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=6,
        )
        txt = re.sub(r"<script.*?</script>|<style.*?</style>", " ", r.text, flags=re.S)
        txt = re.sub(r"&nbsp;", " ", txt)
        txt = re.sub(r"<[^>]+>", " ", txt)
        txt = re.sub(r"\s+", " ", txt)
        m_area = re.search(r"면적\s+([\d,\.]+)\s*㎡", txt)
        m_loc = re.search(r"소재지\s+([가-힣0-9\s\-]+?)\s+지목", txt)
        if m_area:
            out["area"] = float(m_area.group(1).replace(",", ""))
        if m_loc:
            out["loc"] = m_loc.group(1).strip()
        rows = _jiga_rows_cached(pnu)
        if rows:
            out["official_won"] = rows[-1]["won"]
            out["official_ym"] = rows[-1]["ym"]
    except Exception:
        pass
    # 토지이음 장애/누락 시 핀테이트 공적자료로 보완
    if not out.get("area") or not out.get("official_won"):
        fb = _fintate_land_fallback(pnu)
        if not out.get("area") and fb.get("area"):
            out["area"] = fb["area"]
        if not out.get("loc") and fb.get("loc"):
            out["loc"] = fb["loc"]
        if not out.get("official_won") and fb.get("official_won"):
            out["official_won"] = fb["official_won"]
            out["official_ym"] = fb.get("official_ym") or ""
        if fb.get("from_fintate"):
            out["fallback_source"] = "fintate"
    if out.get("area") and out.get("official_won") and not out.get("fallback_source"):
        _cache_write(key, out)
    return out


def _jiga_at_year(rows, year: str):
    """거래연도 공시지가. 해당 연도가 없으면 가장 가까운 연도값(최대 5년 차)을 쓰고 사용 연도를 표시한다."""
    if not rows or not year or not str(year).isdigit():
        return None, "", None
    want = int(year)
    by_year = {}
    for x in rows:
        y = str(x.get("ym", ""))[:4]
        if y.isdigit():
            by_year[int(y)] = x
    if not by_year:
        return None, "", None
    if want in by_year:
        return by_year[want]["won"], by_year[want]["ym"], want
    nearest = min(by_year.keys(), key=lambda y: (abs(y - want), -y))
    if abs(nearest - want) > 5:
        return None, "", None
    return by_year[nearest]["won"], by_year[nearest]["ym"], nearest


def _man_from_amount(v):
    """'388,000' / 388000 → 388000.0 (만원)."""
    if isinstance(v, (int, float)):
        return float(v)
    s = re.sub(r"[^\d.]", "", str(v or ""))
    try:
        return float(s) if s else 0.0
    except Exception:
        return 0.0


def _short_addr(addr: str):
    """'부산광역시 동래구 사직동 99-36번지' → '사직동 99-36'."""
    a = str(addr or "").strip()
    m = re.search(r"([가-힣0-9]+(?:동|읍|면|리))\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", a)
    if m:
        bun = m.group(3)
        ji = m.group(4)
        jb = f"{bun}-{ji}" if ji and ji != "0" else bun
        return f"{m.group(1)} {'산' if m.group(2) else ''}{jb}".strip()
    return a[:24]


def _pnu_from_parcel_address(addr: str, bcode: str):
    """콘마켓 필지 주소 + 대상 필지의 법정동코드(10자리) → 19자리 PNU."""
    m = re.search(r"(?:동|읍|면|리)\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", str(addr or ""))
    if not m or not (isinstance(bcode, str) and len(bcode) == 10 and bcode.isdigit()):
        return ""
    bun = m.group(2).zfill(4)
    ji = (m.group(3) or "0").zfill(4)
    gbn = "2" if m.group(1) else "1"
    return f"{bcode}{gbn}{bun}{ji}"


def _cm_comp_candidates(prop_kind: str, similar_trades, cm_rows):
    """공시지가 배수 계산에 쓸 콘마켓 실거래 후보 (동일 유형, 총액·대지면적·거래일 존재)."""
    rows = cm_rows if cm_rows is not None else [t for t in (similar_trades or []) if t.get("source") == "콘마켓"]
    out = []
    for t in rows or []:
        if t.get("source") != "콘마켓":
            continue
        if prop_kind and t.get("kind") and t.get("kind") != prop_kind:
            continue
        price = float(t.get("price_won") or 0)
        ext = float(t.get("land_extent") or 0)
        ymd = str(t.get("deal_ymd") or "")
        ym = str(t.get("deal_ym") or "")
        if not ym and len(ymd) >= 7:
            ym = ymd[:7].replace("-", "")
        dist = float(t.get("dist_m") or 0)
        if price <= 0 or ext <= 0 or len(ym) < 6 or not ym[:4].isdigit() or dist <= 0:
            continue
        out.append({
            "label": _short_addr(t.get("name") or ""),
            "name": t.get("name") or "",
            "pnu": "",
            "cm_pnu": str(t.get("cm_pnu") or ""),
            "cm_pid": str(t.get("cm_pid") or ""),
            "deal_ym": ym[:6],
            "deal_ymd": ymd,
            "dist_m": dist,
            "price": price,
            "land_extent": ext,
            "price_py_won": float(t.get("price_py_won") or 0),
            "lat": t.get("lat"),
            "lng": t.get("lng"),
            "source": "콘마켓",
        })
    out.sort(key=lambda x: (-int(x["deal_ym"]), x["dist_m"]))
    return out


def _fintate_comp_candidates(prop_kind: str, similar_trades, live_rows):
    """공시지가 배수 계산에 쓸 핀테이트 주변 실거래 후보.

    pnu 가 19자리 실제 필지고유번호라 주소·PNU 확인 없이 바로 공시지가를 조회한다.
    lat·lng 를 그대로 담아 비교사례 지도에 핀으로 표시된다.
    """
    rows = live_rows if live_rows is not None else [t for t in (similar_trades or []) if t.get("source") == "핀테이트"]
    out = []
    for t in rows or []:
        if t.get("source") != "핀테이트":
            continue
        if prop_kind and t.get("kind") and t.get("kind") != prop_kind:
            continue
        pnu = str(t.get("f_pnu") or t.get("pnu") or "")
        if len(pnu) != 19 or not pnu.isdigit():
            continue
        price = float(t.get("price_won") or 0)
        ext = float(t.get("land_extent") or 0)
        ymd = str(t.get("deal_ymd") or "")
        ym = str(t.get("deal_ym") or "")
        if not ym and len(ymd) >= 7:
            ym = ymd[:7].replace("-", "")
        dist = float(t.get("dist_m") or 0)
        if price <= 0 or ext <= 0 or len(ym) < 6 or not ym[:4].isdigit() or dist <= 0:
            continue
        out.append({
            "label": _short_addr(t.get("name") or ""),
            "name": t.get("name") or "",
            "pnu": pnu,
            "cm_pnu": "",
            "cm_pid": "",
            "deal_ym": ym[:6],
            "deal_ymd": ymd,
            "dist_m": dist,
            "price": price,
            "land_extent": ext,
            "price_py_won": float(t.get("price_py_won") or 0),
            "lat": t.get("lat"),
            "lng": t.get("lng"),
            "source": "핀테이트",
        })
    out.sort(key=lambda x: (-int(x["deal_ym"]), x["dist_m"]))
    return out


def _simple_pyeong_fallback(prop_kind: str, similar_trades, target_area: float, building):
    """공시지가 배수 사례가 부족할 때만 쓰는 '단순 평당가 참고 추정' (공시지가 배수라고 부르지 않음)."""
    units = []
    if prop_kind == "토지":
        for t in similar_trades or []:
            if t.get("kind") != "토지":
                continue
            u = float(t.get("unit_man_py") or 0)
            if u <= 0:
                amt = _man_from_amount(t.get("deal_amount"))
                area = float(t.get("area") or 0)
                if amt > 0 and area > 0:
                    u = amt / (area / PY_SQM)
            if u > 0:
                units.append(u)
        units = units[:20]
        basis_area = target_area
        basis_label = "대지면적"
    elif prop_kind == "상업·업무":
        for t in similar_trades or []:
            if t.get("kind") != "상업·업무":
                continue
            u = float(t.get("unit_man_py") or 0)
            if u > 0:
                units.append(u)
        units = units[:20]
        basis_area = float((building or {}).get("tot_area") or 0)
        basis_label = "건물 연면적"
    else:
        return None
    if len(units) < 2 or basis_area <= 0:
        return None
    vals = sorted(units)
    med = _pct(vals, 0.5)
    q1 = _pct(vals, 0.25)
    q3 = _pct(vals, 0.75)
    py = basis_area / PY_SQM
    est_man = med * py
    return {
        "ok": False,
        "method": "simple_pyeong",
        "badge": "단순 평당가 참고 추정 (공시지가 배수 아님)",
        "method_label": "단순 평당가 참고 추정",
        "est_total": int(round(est_man * 10000)),
        "est_low": int(round(q1 * py * 10000)),
        "est_high": int(round(q3 * py * 10000)),
        "est_unit_sqm": int(round(med * 10000 / PY_SQM)),
        "est_pyeong": int(round(med * 10000)),
        "unit_man_py": round(med, 1),
        "target_area": round(basis_area, 2),
        "comp_count": len(units),
        "basis": f"{basis_label} {round(basis_area, 1):,}㎡({py:.1f}평) × 주변 동일유형 단순 평당가 중앙값 {med:,.0f}만원/평",
        "note": "거래연도 공시지가 자료를 확보한 비교사례가 2건 미만이라, 공시지가 배수 방식 대신 주변 동일유형의 단순 평당가만 참고한 값입니다.",
    }


def _apt_valuation(exact_trades, similar_trades, prop_kind="아파트", target_coord=None):
    """아파트 / 연립·다세대 / 오피스텔: 동일 단지·필지(없으면 인근) 최근 실거래 평당 단가 중앙값 × 최근 거래 면적.

    [2026.12.26.6] 비교사례 comp 에 name·jibun·floor·scope·same_complex·lat·lng 를 채운다.
    · 동일 단지(same_complex) 거래는 대상 단지 좌표(target_coord)를 써서 지도에 `동일 단지 N건` 배지 1개로 묶는다.
    · 인근 단지 거래는 거래에 좌표가 있으면 그 좌표(없으면 번호 핀 없음)를 쓴다.
    """
    def prep(t):
        # 유사거래에 합친 전·월세 항목(deal_type=전세/월세)은 매매 추정가 표본이 될 수 없다.
        if str(t.get("deal_type") or "") in ("전세", "월세"):
            return None
        amt = _man_from_amount(t.get("deal_amount"))
        area = float(t.get("area") or 0)
        ym = str(t.get("deal_ym") or "")
        if amt <= 0 or area <= 0 or not (len(ym) == 6 and ym.isdigit()):
            return None
        mi = int(ym[:4]) * 12 + int(ym[4:6])
        return {
            "t": t, "ym": ym, "mi": mi, "area": area,
            "amount_man": amt, "unit": amt / (area / PY_SQM),
        }

    ex = [x for x in (prep(t) for t in (exact_trades or [])) if x]
    src = "exact"
    pool = ex
    if len(pool) < 3:
        sim = [x for x in (prep(t) for t in (similar_trades or []) if (t.get("kind") in (None, "", prop_kind))) if x]
        if sim:
            src = "similar"
            pool = sim + ex
    if not pool:
        return None
    latest_mi = max(x["mi"] for x in pool)
    win = [x for x in pool if latest_mi - x["mi"] <= 24]
    if len(win) < 3:
        win = pool[:20]
    win.sort(key=lambda x: (x["mi"], str(x["t"].get("deal_day") or "").zfill(2)), reverse=True)
    ref = win[0]
    ref_area = ref["area"]
    band = [x for x in win if abs(x["area"] - ref_area) <= ref_area * 0.07]
    use = band if len(band) >= 3 else win
    use = use[:10]
    vals0 = sorted(x["unit"] for x in use)
    med0 = _pct(vals0, 0.5)
    kept = [x for x in use if 0.75 * med0 <= x["unit"] <= 1.35 * med0]
    dropped = len(use) - len(kept)
    if len(kept) < 2:
        kept = use
        dropped = 0
    kept = kept[:8]
    vals = sorted(x["unit"] for x in kept)
    med = _pct(vals, 0.5)
    q1 = _pct(vals, 0.25)
    q3 = _pct(vals, 0.75)
    ref_py = ref_area / PY_SQM
    scope = ("동일 단지" if prop_kind == "아파트" else "동일 필지") if src == "exact" else ("인근 단지" if prop_kind == "아파트" else "인근 유사")
    same_complex = (src == "exact")

    def _fnum(v):
        try:
            f = float(v)
            return f if math.isfinite(f) and f != 0 else None
        except Exception:
            return None

    comps = []
    for x in kept:
        t = x["t"]
        dist = None
        m = re.match(r"^반경\s*([\d.]+)\s*(km|m)", str(t.get("umd_nm") or ""))
        if m:
            dist = round(float(m.group(1)) * (1000 if m.group(2) == "km" else 1))
        umd_nm = str(t.get("umd_nm") or "").strip()
        jibun_raw = str(t.get("jibun") or "").strip()
        jibun_txt = ""
        if jibun_raw and not umd_nm.startswith("반경"):
            jibun_txt = (umd_nm + " " + jibun_raw).strip() if umd_nm else jibun_raw
        lat_v, lng_v = _fnum(t.get("lat")), _fnum(t.get("lng"))
        if same_complex and target_coord and target_coord[0] and target_coord[1]:
            lat_v, lng_v = float(target_coord[0]), float(target_coord[1])
        comps.append({
            "label": t.get("name") or (t.get("umd_nm") or "거래"),
            "name": str(t.get("name") or ""),
            "jibun": jibun_txt,
            "scope": scope,
            "same_complex": bool(same_complex),
            "lat": lat_v,
            "lng": lng_v,
            "pnu": "",
            "deal_ym": x["ym"],
            "deal_ymd": "",
            "dist_m": dist,
            "floor": str(t.get("floor") or ""),
            "comp_area": round(x["area"], 2),
            "comp_total": int(round(x["amount_man"] * 10000)),
            "comp_total_man": int(round(x["amount_man"])),
            "comp_unit_sqm": int(round(x["unit"] * 10000 / PY_SQM)),
            "comp_pyeong": int(round(x["unit"] * 10000)),
            "unit_man_py": round(x["unit"], 1),
            "source": t.get("source") or "실거래",
        })
    area_note = "" if len(band) >= 3 else " (동일 면적대 3건 미만 → 최근 거래 전체)"
    method_key = "apt_recent_median" if prop_kind == "아파트" else "unit_recent_median"
    return {
        "ok": True,
        "method": method_key,
        "badge": f"{prop_kind} 최근 실거래 중앙값 · {scope} {len(kept)}건",
        "method_label": f"{prop_kind} 최근 실거래 비교",
        "est_total": int(round(med * ref_py * 10000)),
        "est_low": int(round(q1 * ref_py * 10000)),
        "est_high": int(round(q3 * ref_py * 10000)),
        "est_unit_sqm": int(round(med * 10000 / PY_SQM)),
        "est_pyeong": int(round(med * 10000)),
        "unit_man_py": round(med, 1),
        "ratio_median": round(med, 1),
        "ratio_low": round(q1, 1),
        "ratio_high": round(q3, 1),
        "target_jiga": 0,
        "target_jiga_ym": "",
        "target_area": round(ref_area, 2),
        "comp_count": len(kept),
        "comps": comps,
        "dropped_count": dropped,
        "basis": f"최근 거래 면적 {round(ref_area, 1):,}㎡({ref_py:.1f}평) × 평당 실거래가 중앙값 {med:,.0f}만원/평{area_note}",
        "note": "전용면적 기준 평당 실거래가의 중앙값입니다. 동일 단지 최근 24개월 실거래를 우선 사용하고, 부족하면 인근 단지 실거래를 참고합니다.",
        "disclaimer": "감정평가액이 아닌 참고용 추정치입니다 (층·향·수리 상태·특수관계 거래 미반영).",
        "reason": "",
    }


# ── 상가주택(상업·업무 건물 중 주거+상가 혼합) 판별 · 층별 신축단가 분리 ─────────────
#   · 단가 출처: 한국부동산원 「2025년도 건물신축단가표 용도별 평균값」(국토교통부 시달, 2025-11 발간)
#     - 근린생활시설 1,920,997원/㎡ (≈635.0만원/평) — 기존 BUILD_COST_REF.official 과 동일
#     - 다가구 주택 2,079,879원/㎡ (≈687.6만원/평) — 용도별 평균값 표의 주택(다가구 주택) 단가
SHOP_HOUSE_COM_UNIT = {"label": "근린생활시설", "won_per_m2": 1920997, "man_per_pyeong": 635.0}
SHOP_HOUSE_RES_UNIT = {"label": "다가구 주택", "won_per_m2": 2079879, "man_per_pyeong": 687.6}
SHOP_HOUSE_RES_RE = re.compile(r"(단독주택|다가구|공동주택|아파트|연립주택|다세대|다중주택|주거용)")
SHOP_HOUSE_COM_RE = re.compile(
    r"(근린생활시설|근린생활|판매시설|판매|업무시설|소매점|상가|점포|학원|교습소|음식점|미용|사무소|도소매|휴게)"
)
SHOP_HOUSE_ETC_RE = re.compile(
    r"(주차장|계단실|복도|화장실|기계실|전기실|발전기실|창고|부대시설|관리사무소|경비실|승강기|엘리베이터|보일러|펌프|MDF|방재실|피난|옥탑|물탱크|E\.V|계량기|휀룸|주민공동시설|보육시설|작은도서관|경로당|택배)"
)


def _classify_floor_use(f):
    """건축물대장 층별현황 행 → 'residential'(주택) / 'commercial'(상가) / 'other' / ''."""
    main = str((f or {}).get("mainPurps") or "")
    etc = str((f or {}).get("etcPurps") or "")
    txt = f"{main} {etc}".strip()
    if not txt:
        return ""
    if SHOP_HOUSE_ETC_RE.search(txt):
        return "other"
    if SHOP_HOUSE_COM_RE.search(txt):
        return "commercial"
    if SHOP_HOUSE_RES_RE.search(txt):
        return "residential"
    return "other"


def _shop_house_info(prop_kind, building, floors):
    """상업·업무 건물의 층별 용도에 주거와 상가가 함께 있으면 '상가주택' 구성·단가 분리 정보를 반환한다."""
    if prop_kind != "상업·업무" or not building or not floors:
        return None
    res_m2 = com_m2 = oth_m2 = 0.0
    res_floors, com_floors = [], []
    for f in floors:
        try:
            area = float((f or {}).get("area") or 0)
        except Exception:
            area = 0.0
        if area <= 0:
            continue
        cls = _classify_floor_use(f)
        lbl = str((f or {}).get("flrNoNm") or "")
        if cls == "residential":
            res_m2 += area
            if lbl and lbl not in res_floors:
                res_floors.append(lbl)
        elif cls == "commercial":
            com_m2 += area
            if lbl and lbl not in com_floors:
                com_floors.append(lbl)
        else:
            oth_m2 += area
    if res_m2 <= 0 or com_m2 <= 0:
        return None
    tot = res_m2 + com_m2 + oth_m2
    res_share = res_m2 / (res_m2 + com_m2)
    res_alloc = res_m2 + oth_m2 * res_share
    com_alloc = com_m2 + oth_m2 * (1.0 - res_share)
    return {
        "is_shop_house": True,
        "badge": "상가주택",
        "residential_area_m2": round(res_m2, 1),
        "commercial_area_m2": round(com_m2, 1),
        "other_area_m2": round(oth_m2, 1),
        "residential_area_alloc_m2": round(res_alloc, 1),
        "commercial_area_alloc_m2": round(com_alloc, 1),
        "total_area_m2": round(tot, 1),
        "residential_pct": round(res_alloc / tot * 100.0, 1) if tot > 0 else 0.0,
        "commercial_pct": round(com_alloc / tot * 100.0, 1) if tot > 0 else 0.0,
        "residential_floors": res_floors,
        "commercial_floors": com_floors,
        "residential_unit": dict(SHOP_HOUSE_RES_UNIT),
        "commercial_unit": dict(SHOP_HOUSE_COM_UNIT),
        "source": "건축물대장 층별현황(주용도·기타용도) 면적 기준 · 한국부동산원 2025년도 건물신축단가표 용도별 평균값",
    }


def _shop_house_cost_split(shop_house, tot_area):
    """상가주택 층별 용도 면적으로 신축비를 분리 계산: 상가×근생 단가 + 주택×주택 단가 (기타 면적은 비율 배분)."""
    if not (shop_house and shop_house.get("is_shop_house")):
        return None
    com_a = float(shop_house.get("commercial_area_alloc_m2") or shop_house.get("commercial_area_m2") or 0)
    res_a = float(shop_house.get("residential_area_alloc_m2") or shop_house.get("residential_area_m2") or 0)
    if com_a <= 0 or res_a <= 0:
        return None
    com_cost = int(round(com_a * SHOP_HOUSE_COM_UNIT["won_per_m2"]))
    res_cost = int(round(res_a * SHOP_HOUSE_RES_UNIT["won_per_m2"]))
    return {
        "commercial_area_m2": round(com_a, 1),
        "commercial_unit_won_m2": SHOP_HOUSE_COM_UNIT["won_per_m2"],
        "commercial_unit_man_py": SHOP_HOUSE_COM_UNIT["man_per_pyeong"],
        "commercial_unit_label": SHOP_HOUSE_COM_UNIT["label"],
        "commercial_cost_new": com_cost,
        "residential_area_m2": round(res_a, 1),
        "residential_unit_won_m2": SHOP_HOUSE_RES_UNIT["won_per_m2"],
        "residential_unit_man_py": SHOP_HOUSE_RES_UNIT["man_per_pyeong"],
        "residential_unit_label": SHOP_HOUSE_RES_UNIT["label"],
        "residential_cost_new": res_cost,
        "total_cost_new": com_cost + res_cost,
        "total_area_m2": round(float(tot_area or 0), 1),
        "residential_floors": shop_house.get("residential_floors") or [],
        "commercial_floors": shop_house.get("commercial_floors") or [],
        "other_area_m2": shop_house.get("other_area_m2") or 0,
        "note": "층별 용도 면적 비율로 상가 면적 × 근린생활시설 단가 / 주택 면적 × 다가구 주택 단가를 분리 적용",
    }


def _useful_life_years(strct_text):
    """구조별 통상 내용연수(년) — 원가법 정액 감가 참고치."""
    s = str(strct_text or "")
    if any(k in s for k in ("철골철근콘크리트", "SRC", "철근콘크리트", "프리캐스트", "PC구조")):
        return 50, "RC·SRC조"
    if any(k in s for k in ("철골", "강구조", "경량철골")):
        return 40, "철골조"
    if any(k in s for k in ("벽돌", "조적", "연와", "블록")):
        return 35, "조적·벽돌조"
    if any(k in s for k in ("목조", "통나무", "나무")):
        return 30, "목조"
    return 45, (s.strip() or "구조 미확인")


def _comp_bld_est_at_year(detail, deal_year, unit_won_m2):
    """비교사례 필지의 거래연도 기준 감가 반영 건물 추정가(원가법) 합계."""
    blds = _fintate_main_buildings(detail)
    if not blds:
        return 0
    total_bld = 0
    for b in blds:
        try:
            area = float(b.get("totalFloorArea") or 0)
        except Exception:
            area = 0.0
        if area <= 0:
            continue
        ymd = _fintate_ymd(b.get("approvalDate"))
        yr = int(ymd[:4]) if len(ymd) >= 4 else 0
        if yr <= 1900:
            continue
        # 거래연도 이후에 사용승인된 건물은 거래 당시 존재하지 않았으므로 제외
        if deal_year and yr > deal_year + 1:
            continue
        useful_life, _ = _useful_life_years(b.get("structure") or "")
        age = max(0, (int(deal_year) if deal_year else yr) - yr)
        remain_ratio = max(0.20, round(1.0 - (age / float(useful_life)) * 0.90, 4))
        total_bld += int(round(area * unit_won_m2 * remain_ratio))
    return total_bld


def _compute_summation_valuation(kept_recs, target_jiga, target_area, prop_kind, building, now_year, shop_house=None):
    """적산법(독립 토지 추정 + 건물 원가법 합산):
    비교사례 각각의 (매매가 − 거래 당시 감가 건물가) ÷ 거래연도 공시지가 총액으로 순수 토지 배수를 구하고,
    대상 토지 추정치(대상 공시지가 총액 × 순수 토지 배수 중앙값) + 대상 건물 추정치(원가법)로 합산한다.
    고층·고용적률 건물이 주변 저층 배수 중앙값 때문에 과소평가·토지 0.65배로 왜곡되는 문제를 해결한다.
    """
    if prop_kind == "토지" or not building or not kept_recs:
        return None
    if not target_jiga or not target_area or target_area <= 0:
        return None
    tot_area = float(building.get("tot_area") or 0)
    bld_year = 0
    try:
        bld_year = int(str(building.get("approval_year") or "")[:4] or str(building.get("use_apr_day") or "")[:4] or 0)
    except Exception:
        bld_year = 0
    if tot_area <= 0 or bld_year <= 1900:
        return None

    unit_won_m2 = int((BUILD_COST_REF.get("official") or {}).get("won_per_m2") or 1920997)
    unit_man_py = int((BUILD_COST_REF.get("official") or {}).get("man_per_pyeong") or 635)
    strct_raw = building.get("strct") or ""
    useful_life, strct_label = _useful_life_years(strct_raw)
    age = max(0, int(now_year) - bld_year)
    remain_ratio = max(0.20, round(1.0 - (age / float(useful_life)) * 0.90, 4))
    cost_split = _shop_house_cost_split(shop_house, tot_area)
    if cost_split:
        replacement_new = int(cost_split["total_cost_new"])
    else:
        replacement_new = int(round(tot_area * unit_won_m2))
    bld_est = int(round(replacement_new * remain_ratio))

    # 비교사례의 핀테이트 건축물대장을 병렬 조회(캐시 우선, 없으면 3초 타임아웃)
    pnu_list = []
    seen_p = set()
    for r in kept_recs:
        p = (r.get("c") or {}).get("pnu") or ""
        if len(p) == 19 and p.isdigit() and p not in seen_p:
            seen_p.add(p)
            pnu_list.append(p)
    detail_map = {}
    if pnu_list:
        try:
            with ThreadPoolExecutor(max_workers=8) as ex:
                for p, det in zip(pnu_list, ex.map(_fintate_parcel_detail, pnu_list)):
                    if det is not None:
                        detail_map[p] = det
        except Exception:
            pass

    land_pairs = []
    skipped = 0
    for r in kept_recs:
        c = r.get("c") or {}
        p = c.get("pnu") or ""
        det = detail_map.get(p)
        if det is None:
            skipped += 1
            continue
        price = float(c.get("price") or 0)
        ext = float(c.get("land_extent") or 0)
        jiga = float(r.get("jiga") or 0)
        if price <= 0 or ext <= 0 or jiga <= 0:
            skipped += 1
            continue
        ym = str(c.get("deal_ym") or "")
        deal_year = int(ym[:4]) if len(ym) >= 4 and ym[:4].isdigit() else int(now_year)
        comp_bld = _comp_bld_est_at_year(det, deal_year, unit_won_m2)
        implied_land = price - comp_bld
        if implied_land <= 0:
            skipped += 1
            continue
        lr = implied_land / (jiga * ext)
        if 0.6 <= lr <= 6.0:
            land_pairs.append((lr, float(r.get("weight") or 1.0)))
        else:
            skipped += 1

    if len(land_pairs) < 3:
        return None

    land_med = _weighted_pct(land_pairs, 0.5)
    land_q1 = _weighted_pct(land_pairs, 0.25)
    land_q3 = _weighted_pct(land_pairs, 0.75)
    jiga_total = int(round(target_jiga * target_area))
    land_est = int(round(jiga_total * land_med))
    land_low = int(round(jiga_total * land_q1))
    land_high = int(round(jiga_total * land_q3))
    total_est = land_est + bld_est
    total_low = land_low + bld_est
    total_high = land_high + bld_est
    bld_share = round((bld_est / float(total_est)) * 100.0, 1) if total_est > 0 else 0.0
    land_share = round(max(0.0, 100.0 - bld_share), 1)
    unit_note = "한국부동산원 2025 건물신축단가표(근린생활시설 평균 635만원/평)"
    if cost_split:
        unit_note = (
            "한국부동산원 2025 건물신축단가표 — 상가(근린생활시설) 635만원/평 · "
            "주택(다가구 주택) 687.6만원/평, 층별 용도 면적 비율로 분리 계산"
        )
    elif prop_kind != "상업·업무":
        unit_note += f" · {prop_kind} 참고 적용"

    return {
        "ok": True,
        "mode": "summation",
        "total_est": int(total_est),
        "total_low": int(total_low),
        "total_high": int(total_high),
        "jiga_total": jiga_total,
        "land_est": int(land_est),
        "land_unit_sqm": int(round(land_est / target_area)),
        "land_unit_py": int(round(land_est / target_area * PY_SQM)),
        "land_jiga_ratio": round(land_med, 2),
        "land_ratio_low": round(land_q1, 2),
        "land_ratio_high": round(land_q3, 2),
        "land_comp_count": len(land_pairs),
        "land_comp_skipped": skipped,
        "land_share_pct": land_share,
        "bld_est": int(bld_est),
        "bld_unit_sqm": int(round(bld_est / tot_area)),
        "bld_unit_py": int(round(bld_est / tot_area * PY_SQM)),
        "bld_share_pct": bld_share,
        "bld_tot_area": round(tot_area, 1),
        "bld_approval_year": bld_year,
        "bld_age_years": age,
        "bld_strct": strct_label,
        "bld_useful_life": useful_life,
        "bld_remain_pct": round(remain_ratio * 100.0, 1),
        "bld_new_cost": replacement_new,
        "bld_unit_won_m2": unit_won_m2,
        "bld_unit_man_py": unit_man_py,
        "bld_cost_split": cost_split,
        "bld_exceeds_total": False,
        "unit_source": unit_note,
        "note": (
            f"적산법(토지 독립 추정 + 건물 원가법 합산): 비교사례 {len(land_pairs)}건에서 거래 당시 건물가를 뺀 "
            f"순수 토지 배수 중앙값({land_med:.2f}배)으로 토지를 따로 구하고, 대상 건물 원가법 추정치를 합산했습니다."
            + (
                f" 건물값은 층별 용도 면적 비율로 상가 {cost_split['commercial_area_m2']:,.1f}㎡ × 근린생활시설 "
                f"{cost_split['commercial_unit_man_py']:g}만원/평 + 주택 {cost_split['residential_area_m2']:,.1f}㎡ × "
                f"다가구 주택 {cost_split['residential_unit_man_py']:g}만원/평으로 나눠 계산했습니다(상가주택)."
                if cost_split else ""
            )
        ),
    }


def _compute_split_valuation(est_total, target_jiga, target_area, prop_kind, building, now_year, shop_house=None):
    """비교 추정 총액을 토지 추정치 / 건물 추정치(원가법 감가 반영)로 분리 (참고용)."""
    if not est_total or est_total <= 0 or not target_jiga or not target_area or target_area <= 0:
        return None
    jiga_total = int(round(target_jiga * target_area))
    if prop_kind == "토지":
        return {
            "ok": True,
            "mode": "pure_land",
            "total_est": int(est_total),
            "jiga_total": jiga_total,
            "land_est": int(est_total),
            "land_unit_sqm": int(round(est_total / target_area)),
            "land_unit_py": int(round(est_total / target_area * PY_SQM)),
            "land_jiga_ratio": round(est_total / jiga_total, 2) if jiga_total > 0 else None,
            "land_share_pct": 100.0,
            "bld_est": 0,
            "bld_share_pct": 0.0,
            "note": "나대지(토지) 물건으로 총 추정가 전체가 토지 추정치입니다.",
        }
    if not building:
        return None
    tot_area = float(building.get("tot_area") or 0)
    bld_year = 0
    try:
        bld_year = int(str(building.get("approval_year") or "")[:4] or str(building.get("use_apr_day") or "")[:4] or 0)
    except Exception:
        bld_year = 0
    if tot_area <= 0 or bld_year <= 1900:
        return None

    strct_raw = building.get("strct") or ""
    useful_life, strct_label = _useful_life_years(strct_raw)
    age = max(0, int(now_year) - bld_year)
    # 정액법 감가 (내용연수 경과 시 최소 잔존가치 20% 유지 — 전국 백테스트 반영)
    remain_ratio = max(0.20, round(1.0 - (age / float(useful_life)) * 0.90, 4))
    unit_won_m2 = int((BUILD_COST_REF.get("official") or {}).get("won_per_m2") or 1920997)
    unit_man_py = int((BUILD_COST_REF.get("official") or {}).get("man_per_pyeong") or 635)
    cost_split = _shop_house_cost_split(shop_house, tot_area)
    if cost_split:
        replacement_new = int(cost_split["total_cost_new"])
    else:
        replacement_new = int(round(tot_area * unit_won_m2))
    bld_est = int(round(replacement_new * remain_ratio))
    raw_land_est = int(round(est_total - bld_est))
    exceed = bld_est > est_total
    land_est = max(0, raw_land_est)
    bld_share = round(min(100.0, (bld_est / float(est_total)) * 100.0), 1)
    land_share = round(max(0.0, 100.0 - bld_share), 1)
    unit_note = "한국부동산원 2025 건물신축단가표(근린생활시설 평균 635만원/평)"
    if cost_split:
        unit_note = (
            "한국부동산원 2025 건물신축단가표 — 상가(근린생활시설) 635만원/평 · "
            "주택(다가구 주택) 687.6만원/평, 층별 용도 면적 비율로 분리 계산"
        )
    elif prop_kind != "상업·업무":
        unit_note += f" · {prop_kind} 참고 적용"
    return {
        "ok": True,
        "mode": "cost_residual",
        "total_est": int(est_total),
        "jiga_total": jiga_total,
        "land_est": land_est,
        "land_unit_sqm": int(round(land_est / target_area)) if target_area > 0 else 0,
        "land_unit_py": int(round(land_est / target_area * PY_SQM)) if target_area > 0 else 0,
        "land_jiga_ratio": round(land_est / jiga_total, 2) if jiga_total > 0 else None,
        "land_share_pct": land_share,
        "bld_est": bld_est,
        "bld_unit_sqm": int(round(bld_est / tot_area)) if tot_area > 0 else 0,
        "bld_unit_py": int(round(bld_est / tot_area * PY_SQM)) if tot_area > 0 else 0,
        "bld_share_pct": bld_share,
        "bld_tot_area": round(tot_area, 1),
        "bld_approval_year": bld_year,
        "bld_age_years": age,
        "bld_strct": strct_label,
        "bld_useful_life": useful_life,
        "bld_remain_pct": round(remain_ratio * 100.0, 1),
        "bld_new_cost": replacement_new,
        "bld_unit_won_m2": unit_won_m2,
        "bld_unit_man_py": unit_man_py,
        "bld_cost_split": cost_split,
        "bld_exceeds_total": exceed,
        "unit_source": unit_note,
        "note": (
            "감가 반영 건물가가 비교 추정 총액보다 커서 노후·저평가 또는 거래 표본 확인이 필요합니다."
            if exceed
            else "토지 추정치 = 비교 추정 총액 − 건물 추정치(원가법 정액 감가). 건물 신축·리모델링 상태는 미반영된 참고치입니다."
        ),
    }


def compute_valuation(found, land, building, prop_kind, exact_trades, similar_trades, cm_rows=None, target_pnu=None, floors=None, shop_house=None, apt_full_trades=None, apt_area_types=None):
    """매물 추정가 (참고 추정치). 100% 실제 자료만 사용.

    - 상업·업무 / 토지 / 단독주택: 공시지가 배수 비교 (거래 당시 공시지가 대비 매매가 배수)
        ratio = 사례 매매가 ÷ (사례 거래연도 개별공시지가 × 사례 대지면적)
        추정가 = 대상 개별공시지가 × 대상 대지면적 × 최근·유사급지 사례의 가중 중앙값 배수
        · 최근 7년 우선(부족하면 10년 → 전체), 오래된 거래는 가중치를 낮춤(반감기 5년)
        · 공시지가 급지가 대상의 0.5~2.0배를 벗어난 사례·이상치·특수거래는 제외
    - 아파트: 최근 실거래 평당가 중앙값 × 최근 거래 면적
    - 상가주택(상업·업무 건물 중 주거+상가 혼합): 적산법 건물값을 층별 용도 면적 비율로
      상가 면적 × 근린생활시설 단가 / 주택 면적 × 다가구 주택 단가로 나눠 계산
    """
    if shop_house is None and floors:
        shop_house = _shop_house_info(prop_kind, building, floors)
    # 같은 필지의 '이전 건물'(유형 불일치) 실거래는 실거래 탭 참고 표시용이며, 추정가 산정 표본에서는 반드시 제외한다.
    exact_trades = [t for t in (exact_trades or []) if not (isinstance(t, dict) and t.get("prev_building"))]
    disclaimer = "감정평가액이 아닌 참고용 추정치입니다 (건물 상태·접도·임대수익·용적률 미반영)."
    # 비교사례 지도용 대상 필지 좌표 (계산에는 쓰지 않는 표시용 필드)
    def _opt_coord(v):
        try:
            f = float(v)
            return f if math.isfinite(f) else None
        except Exception:
            return None
    target_lat = _opt_coord((found or {}).get("lat"))
    target_lng = _opt_coord((found or {}).get("lng"))
    if prop_kind not in ("상업·업무", "토지", "아파트", "단독주택", "공장·창고", "연립·다세대", "오피스텔"):
        reason = (
            f"'{prop_kind}' 용도는 이 추정가 방식(토지·단독/다가구·상업/업무·공장/창고·아파트·연립/다세대·오피스텔)의 대상이 아니어서 추정가를 계산하지 않았습니다."
            if prop_kind else "물건 유형을 확인하지 못해 추정가를 계산하지 않았습니다."
        )
        return {"ok": False, "method": "none", "badge": "추정가 산정 보류", "reason": reason, "disclaimer": disclaimer,
                "target_lat": target_lat, "target_lng": target_lng}

    if prop_kind in ("아파트", "연립·다세대", "오피스텔"):
        tcoord = (target_lat, target_lng) if (target_lat and target_lng) else None
        apt = _apt_valuation(exact_trades, similar_trades, prop_kind=prop_kind, target_coord=tcoord)
        if apt:
            apt["target_lat"] = target_lat
            apt["target_lng"] = target_lng
            apt["shop_house"] = None
            # 다평형 공동주택(아파트 등): 전용면적 그룹(평형)별 추정가 요약 — 평형 선택 칩·산정 기준 팝업 연동용
            missing_pts = []
            try:
                pts, missing_pts = _apt_pyeong_types(exact_trades, similar_trades, prop_kind=prop_kind,
                                                     full_trades=apt_full_trades, area_types=apt_area_types,
                                                     target_coord=tcoord)
            except Exception:
                pts, missing_pts = [], []
            if len(pts) >= 2:
                apt["pyeong_types"] = pts
                tarea = float(apt.get("target_area") or 0)
                best = min(pts, key=lambda x: abs(float(x.get("area_m2") or 0) - tarea))
                apt["pyeong_default"] = best.get("pyeong_key")
            if missing_pts:
                apt["missing_pyeongs"] = missing_pts
            if apt_area_types:
                apt["area_type_count"] = len(apt_area_types)
            return apt
        method_key = "apt_recent_median" if prop_kind == "아파트" else "unit_recent_median"
        return {"ok": False, "method": method_key, "badge": "추정가 산정 보류", "reason": f"최근 {prop_kind} 실거래(면적·금액) 자료가 부족해 추정가를 계산하지 않았습니다.", "disclaimer": disclaimer,
                "target_lat": target_lat, "target_lng": target_lng, "shop_house": None}

    # ---- 공시지가 배수 비교 (상업·업무 · 토지) ----
    target_jiga = None
    target_jiga_ym = ""
    if land and land.get("official_won"):
        target_jiga = int(land["official_won"])
        target_jiga_ym = land.get("official_ym") or ""
    if target_jiga is None and target_pnu:
        trows = _jiga_rows_cached(target_pnu)
        if trows:
            target_jiga = trows[-1]["won"]
            target_jiga_ym = trows[-1]["ym"]
    target_area = float((land or {}).get("area") or 0)
    if target_area <= 0 and building:
        target_area = float(building.get("plat_area") or 0)
    if (not target_jiga or target_area <= 0) and target_pnu:
        basic = _eum_basic_cached(target_pnu)
        if not target_jiga and basic.get("official_won"):
            target_jiga = int(basic["official_won"])
            target_jiga_ym = basic.get("official_ym") or ""
        if target_area <= 0 and basic.get("area"):
            target_area = float(basic["area"])

    if not target_jiga or target_area <= 0:
        return {
            "ok": False, "method": "jiga_ratio", "badge": "추정가 산정 보류",
            "reason": "대상 필지의 개별공시지가 또는 대지면적을 확인하지 못해 추정가를 계산하지 않았습니다.",
            "disclaimer": disclaimer,
            "target_lat": target_lat, "target_lng": target_lng, "shop_house": shop_house or None,
        }

    bcode = ""
    if isinstance(target_pnu, str) and len(target_pnu) == 19 and target_pnu.isdigit():
        bcode = target_pnu[:10]
    target_umd = extract_umd((land or {}).get("loc") or (found or {}).get("address") or "") or ""
    target_rows = []
    if isinstance(target_pnu, str) and len(target_pnu) == 19 and target_pnu.isdigit():
        try:
            target_rows = _jiga_rows_cached(target_pnu)
        except Exception:
            target_rows = []

    cands = _cm_comp_candidates(prop_kind, similar_trades, cm_rows) + \
        _fintate_comp_candidates(prop_kind, similar_trades, cm_rows)
    cands.sort(key=lambda x: (-int(x["deal_ym"]), x["dist_m"]))

    def _comp_bcode(addr):
        """비교사례 주소의 법정동코드(10자리). 대상과 같은 동이면 대상 bcode, 다른 동이면 지번 검색으로 확인(30일 캐시)."""
        m = re.search(r"([가-힣]+(?:시|군|구))\s+([가-힣0-9]+(?:동|읍|면))", addr or "")
        if not m:
            return bcode
        if target_umd and m.group(2) == target_umd:
            return bcode
        area_q = f"{m.group(1)} {m.group(2)}"
        key = f"zb_bcode:{area_q}"
        hit = _cache_read(key, JIGA_TTL_SEC)
        if hit is not None:
            return hit.get("bcode") or bcode
        bc = ""
        try:
            bc = get_bcode_for_address(addr) or ""
        except Exception:
            bc = ""
        if bc:
            _cache_write(key, {"bcode": bc})
        return bc or bcode

    bcode_umd = {}

    def _resolve(c):
        if len(c["cm_pnu"]) == 19 and c["cm_pnu"].isdigit():
            c["pnu"] = c["cm_pnu"]
        nm = c["name"] or ""
        addr = nm if re.search(r"(?:동|읍|면|리)\s*(?:산\s*)?\d", nm) else ""
        if not addr:
            pid = c["cm_pid"] or c["cm_pnu"]
            if pid:
                addr = _cm_parcel_address(pid)
                if addr:
                    c["name"] = addr
                    c["label"] = _short_addr(addr)
        if not c.get("pnu") and addr:
            c["pnu"] = _pnu_from_parcel_address(addr, _comp_bcode(addr))
        if addr and c.get("pnu"):
            um = extract_umd(addr)
            if um:
                bcode_umd.setdefault(c["pnu"][:10], um)

    def _label_from_pnu(c):
        lbl = c.get("label") or ""
        if not lbl or lbl.endswith("거래"):
            p = c["pnu"]
            bun = str(int(p[11:15]))
            ji = str(int(p[15:19]))
            jb = f"{bun}-{ji}" if ji != "0" else bun
            um = target_umd if p[:10] == bcode else (bcode_umd.get(p[:10]) or "")
            c["label"] = f"{um} {jb}".strip() if um else f"인근 지번 {jb}"

    now_tm = time.localtime()
    now_mi = now_tm.tm_year * 12 + now_tm.tm_mon

    def _age_years(c):
        ym = c.get("deal_ym") or ""
        if not (len(ym) >= 6 and ym[:4].isdigit() and ym[4:6].isdigit()):
            return 99999.0
        return max(0.0, (now_mi - (int(ym[:4]) * 12 + int(ym[4:6]))) / 12.0)

    records = []
    probed = 0
    self_excluded = 0
    target_jibun_key = _jibun_key(extract_jibun((land or {}).get("loc") or (found or {}).get("address") or "") or "")

    ratio_lo = _ratio_floor(prop_kind, land)

    def _is_target_self(c):
        """자기거래 누수(LOO) 차단: pnu 일치, 또는 거래 25m 이내이면서 같은 동·지번."""
        p = str(c.get("pnu") or "")
        if target_pnu and p == str(target_pnu):
            return True
        try:
            dist = float(c.get("dist_m") or 0)
        except Exception:
            dist = 0.0
        if dist <= 25 and target_jibun_key:
            lbl = c.get("label") or c.get("name") or ""
            jk = _jibun_key(extract_jibun(lbl) or "")
            um = extract_umd(lbl)
            if jk == target_jibun_key and (not um or not target_umd or um == target_umd):
                return True
        return False

    def _probe(n):
        """최신 거래부터 n번째 후보까지 주소·PNU를 확인하고 연도별 공시지가로 배수·급지·가중치를 계산한다."""
        nonlocal probed, self_excluded
        n = min(len(cands), n)
        if n <= probed:
            return
        batch = cands[probed:n]
        probed = n
        try:
            with ThreadPoolExecutor(max_workers=6) as ex:
                list(ex.map(_resolve, batch))
        except Exception:
            pass
        all_resolved = [c for c in batch if c.get("pnu")]
        for c in all_resolved:
            _label_from_pnu(c)
        resolved = []
        for c in all_resolved:
            if _is_target_self(c):
                self_excluded += 1
            else:
                resolved.append(c)
        jiga_map = {}
        if resolved:
            try:
                # 공시지가 조회(토지이음)는 후보가 30건까지 늘어날 수 있어 8개 동시 조회로 응답 시간을 지킨다
                with ThreadPoolExecutor(max_workers=8) as ex:
                    for pnu, rows in zip([c["pnu"] for c in resolved], ex.map(_jiga_rows_cached, [c["pnu"] for c in resolved])):
                        jiga_map[pnu] = rows
            except Exception:
                for c in resolved:
                    if c["pnu"] not in jiga_map:
                        jiga_map[c["pnu"]] = _jiga_rows_cached(c["pnu"])
        for c in resolved:
            rows = jiga_map.get(c["pnu"]) or []
            ym = c["deal_ym"]
            year = ym[:4]
            jiga, jiga_ym, used_year = _jiga_at_year(rows, year)
            rec = {
                "c": c, "no_jiga": not bool(jiga), "jiga": jiga, "jiga_ym": jiga_ym,
                "used_year": used_year, "age": _age_years(c),
            }
            if jiga:
                price = float(c["price"])
                ext = float(c["land_extent"])
                ratio = price / (jiga * ext) if ext > 0 else 0.0
                tj, _tjym, _tuy = _jiga_at_year(target_rows, year) if target_rows else (None, "", None)
                if tj:
                    grade = jiga / tj
                    grade_basis = "거래연도"
                else:
                    now_jiga = rows[-1]["won"] if rows else None
                    grade = (now_jiga / target_jiga) if now_jiga else None
                    grade_basis = "최신연도"
                area_sim = 1.0
                try:
                    comp_area = float(c.get("land_extent") or 0)
                    if target_area > 0 and comp_area > 0:
                        area_sim = 1.0 / (1.0 + abs(math.log(target_area / comp_area)))
                except Exception:
                    area_sim = 1.0
                rec.update({
                    "ratio": ratio,
                    "ratio_out": ratio < ratio_lo or ratio > VAL_RATIO_HI,
                    "special": ext < VAL_MIN_AREA_M2 or price < VAL_MIN_PRICE_WON,
                    "grade": grade, "grade_basis": grade_basis,
                    "weight": (0.5 ** (rec["age"] / VAL_HALF_LIFE_YEARS)) * area_sim,
                    "area_sim": round(area_sim, 3),
                })
            records.append(rec)

    def _window(recs, yrs, apply_grade):
        inwin = [r for r in recs if (not r.get("no_jiga")) and r["age"] <= yrs]
        ok, drop_ratio, drop_special, gexc = [], 0, 0, 0
        for r in inwin:
            if r["ratio_out"]:
                drop_ratio += 1
            elif r["special"]:
                drop_special += 1
            elif apply_grade and (r["grade"] is None or r["grade"] < VAL_GRADE_LO or r["grade"] > VAL_GRADE_HI):
                gexc += 1
            else:
                ok.append(r)
        return ok, drop_ratio, drop_special, gexc

    windows = [("최근 7년", VAL_RECENT_YEARS), ("최근 10년", VAL_WIDEN_YEARS), ("전체", 99999.0)]
    win_end = {}
    for label, yrs in windows:
        cnt = sum(1 for c in cands if _age_years(c) <= yrs)
        win_end[label] = min(cnt, VAL_MAX_PROBE)

    sel = None

    def _sel_dict(label, yrs, ok, dr, ds, gexc, relaxed):
        return {
            "label": label, "years": yrs, "kept": ok,
            "drop_ratio": dr, "drop_special": ds, "grade_excluded": gexc, "relaxed": relaxed,
        }

    # 1) 최근 7년 → 10년 → 전체 (급지 유사 필터 적용)
    for label, yrs in windows:
        _probe(win_end[label])
        ok, dr, ds, gexc = _window(records, yrs, True)
        if len(ok) >= VAL_MIN_GRADE_N:
            sel = _sel_dict(label, yrs, ok, dr, ds, gexc, False)
            break
    # 2) 급지 유사 사례가 3건 미만이면 급지 필터를 완화해 다시 선택
    if not sel:
        _probe(min(len(cands), VAL_MAX_PROBE))
        for label, yrs in windows:
            ok, dr, ds, gexc = _window(records, yrs, False)
            if len(ok) >= VAL_MIN_GRADE_N:
                sel = _sel_dict(label, yrs, ok, dr, ds, gexc, True)
                break
    # 3) 그래도 3건 미만이면 2건 이상인 가장 좁은 창으로 계산
    if not sel:
        for label, yrs in windows:
            ok, dr, ds, gexc = _window(records, yrs, False)
            if len(ok) >= 2:
                sel = _sel_dict(label, yrs, ok, dr, ds, gexc, True)
                break

    no_jiga = sum(1 for r in records if r.get("no_jiga"))
    if not sel:
        dr_all = sum(1 for r in records if (not r.get("no_jiga")) and r.get("ratio_out"))
        ds_all = sum(1 for r in records if (not r.get("no_jiga")) and (not r.get("ratio_out")) and r.get("special"))
        reason = (
            f"비교사례가 2건 미만이라 공시지가 배수 추정가를 계산하지 않았습니다 "
            f"(조회 {probed}건 · 공시지가 조회 실패 {no_jiga}건 · 이상치 제외 {dr_all + ds_all}건)."
        )
        out = {
            "ok": False, "method": "jiga_ratio", "badge": "추정가 산정 보류",
            "reason": reason, "dropped_count": dr_all + ds_all, "comp_count": 0,
            "candidate_count": probed, "no_jiga_count": no_jiga,
            "target_jiga": target_jiga, "target_jiga_ym": target_jiga_ym, "target_area": round(target_area, 1),
            "disclaimer": disclaimer,
            "target_lat": target_lat, "target_lng": target_lng, "shop_house": shop_house or None,
        }
        fb = _simple_pyeong_fallback(prop_kind, similar_trades, target_area, building)
        if fb:
            out["fallback"] = fb
        return out

    comps = []
    for r in sel["kept"]:
        c = r["c"]
        year = c["deal_ym"][:4]
        note_y = ""
        if r["used_year"] is not None and str(r["used_year"]) != str(year):
            note_y = f"{year}년 자료 없음 · {r['used_year']}년 공시지가 사용"
        comps.append({
            "label": c["label"],
            "pnu": c["pnu"],
            "lat": c.get("lat"),
            "lng": c.get("lng"),
            "deal_ym": c["deal_ym"],
            "deal_ymd": c["deal_ymd"],
            "dist_m": int(round(c["dist_m"])),
            "comp_total": int(round(c["price"])),
            "comp_total_man": int(round(c["price"] / 10000)),
            "comp_area": round(c["land_extent"], 1),
            "comp_unit_sqm": int(round(c["price"] / c["land_extent"])),
            "comp_pyeong": int(round(c["price"] / c["land_extent"] * PY_SQM)),
            "comp_py_man": int(round(c["price_py_won"] / 10000)) if c["price_py_won"] > 0 else 0,
            "comp_jiga": int(r["jiga"]),
            "comp_jiga_year": str(r["used_year"]),
            "comp_jiga_ym": r["jiga_ym"],
            "jiga_year_note": note_y,
            "deal_year": year,
            "age_years": round(r["age"], 1),
            "weight": round(r["weight"], 2),
            "grade_ratio": round(r["grade"], 2) if r.get("grade") is not None else None,
            "grade_basis": r.get("grade_basis") or "",
            "ratio_raw": r["ratio"],
            "ratio": round(r["ratio"], 2),
            "source": c.get("source") or "콘마켓",
        })

    comps.sort(key=lambda x: (-int(x["deal_ym"]), x["dist_m"]))

    pairs = [(r["ratio"], r["weight"]) for r in sel["kept"]]
    med = _weighted_pct(pairs, 0.5)
    q1 = _weighted_pct(pairs, 0.25)
    q3 = _weighted_pct(pairs, 0.75)
    est_unit_sqm = int(round(target_jiga * med))
    est_total = int(round(target_jiga * med * target_area))
    est_low = int(round(target_jiga * q1 * target_area))
    est_high = int(round(target_jiga * q3 * target_area))
    est_pyeong = int(round(est_unit_sqm * PY_SQM))

    ym_txt = str(target_jiga_ym or "").replace("/", ".")
    window_txt = sel["label"]
    basis = f"{ym_txt} 공시지가 {target_jiga:,}원/㎡ × 대지면적 {target_area:,.1f}㎡ · {window_txt} 비교 {len(comps)}건"
    if sel["relaxed"]:
        grade_txt = (
            f"급지 유사 사례가 {VAL_MIN_GRADE_N}건 미만이라 "
            f"공시지가 급지({VAL_GRADE_LO:g}~{VAL_GRADE_HI:g}배) 필터를 완화했습니다"
        )
    else:
        grade_txt = f"비교사례는 거래연도 공시지가가 대상 같은 연도 공시지가의 {VAL_GRADE_LO:g}~{VAL_GRADE_HI:g}배인 유사 급지만 사용했습니다"
    common_txt = (
        f"최근 {int(VAL_RECENT_YEARS)}년 거래를 우선하고(3건 미만이면 {int(VAL_WIDEN_YEARS)}년→전체로 확장), "
        f"오래된 거래일수록 가중치를 낮춰(반감기 {VAL_HALF_LIFE_YEARS:g}년) 가중 중앙값을 씁니다. "
        f"대상과 대지면적이 비슷한 사례에 가중치를 더 주고(1/(1+|ln(면적비)|)), "
        f"대상 필지 자신의 거래(자기거래)는 비교사례에서 제외합니다. "
        f"{grade_txt}. 배수 {ratio_lo:g}~{VAL_RATIO_HI:g} 밖 이상치와 "
        f"{VAL_MIN_AREA_M2:g}㎡ 미만·{int(VAL_MIN_PRICE_WON / 10000):,}만원 미만 특수거래는 제외합니다."
    )
    if prop_kind == "토지":
        jm_t = str((land or {}).get("jimok") or "").strip()
        if jm_t in ("도로", "구거", "하천", "제방", "철도용지", "수도용지", "유지", "공원", "광장", "묘지", "사적지"):
            common_txt += (
                f" 이 토지는 지목이 '{jm_t}'이라 일반 대지보다 공시지가 대비 시장 배수가 낮게 형성될 수 있어 "
                f"주의가 필요합니다(참고)."
            )
        common_txt += " 거래면적이 대지면적에 못 미치는 지분거래(거래면적 < 대지면적 90%)는 제외합니다."
    if window_txt != "최근 7년":
        common_txt += f" (최근 {int(VAL_RECENT_YEARS)}년 표본 부족 → {window_txt} 기준)"
    bld_year = 0
    if building:
        try:
            bld_year = int(str(building.get("approval_year") or "")[:4] or str(building.get("use_apr_day") or "")[:4] or 0)
        except Exception:
            bld_year = 0
    if bld_year and now_tm.tm_year - bld_year >= 30:
        common_txt += (
            f" {bld_year}년 사용승인 건물(노후)은 별도 건물 감정 없이 "
            f"동일 유형 매매가(건물 포함 총액)에 함께 반영됩니다."
        )
    if prop_kind == "토지":
        note = (
            "추정가 = 대상 개별공시지가 총액(공시지가 × 대지면적) × 비교사례 배수 가중 중앙값. "
            "사례 배수 = 매매가 ÷ 거래연도 개별공시지가(토지 평당 단가 ÷ 거래연도 공시지가). " + common_txt
        )
    else:
        note = (
            "추정가 = 대상 개별공시지가 총액(공시지가 × 대지면적) × 비교사례 배수 가중 중앙값. "
            f"{prop_kind} 사례 배수 = 매매가(토지·건물 포함 총액) ÷ 거래연도 개별공시지가 총액(공시지가 × 대지면적). "
            + common_txt + " 콘마켓 평당가는 건물면적 기준이라 참고로만 표시합니다."
        )
    legacy_est_total = est_total
    summation = _compute_summation_valuation(sel["kept"], target_jiga, target_area, prop_kind, building, now_tm.tm_year, shop_house=shop_house)
    if summation:
        summation["legacy_ratio_total"] = int(legacy_est_total)
        summation["legacy_ratio_median"] = round(med, 2)
        split = summation
        est_total = summation["total_est"]
        est_low = summation["total_low"]
        est_high = summation["total_high"]
        est_unit_sqm = int(round(est_total / target_area))
        est_pyeong = int(round(est_unit_sqm * PY_SQM))
        badge_txt = f"적산법 (토지 {summation['land_jiga_ratio']:.2f}배 · 건물 원가법 · {window_txt} {summation['land_comp_count']}건)"
        method_lbl = "적산법 (토지 배수 + 건물 원가법)"
        note = summation["note"] + " " + common_txt
    else:
        split = _compute_split_valuation(est_total, target_jiga, target_area, prop_kind, building, now_tm.tm_year, shop_house=shop_house)
        badge_txt = f"공시지가 배수 비교 ({med:.2f}배 · {window_txt} {len(comps)}건)"
        method_lbl = "공시지가 배수 비교"
    return {
        "ok": True,
        "method": "jiga_ratio",
        "badge": badge_txt,
        "method_label": method_lbl,
        "shop_house": shop_house or None,
        "est_total": est_total,
        "est_low": est_low,
        "est_high": est_high,
        "est_unit_sqm": est_unit_sqm,
        "est_pyeong": est_pyeong,
        "split": split,
        "ratio_median": round(med, 2),
        "ratio_low": round(q1, 2),
        "ratio_high": round(q3, 2),
        "target_jiga": target_jiga,
        "target_jiga_ym": target_jiga_ym,
        "target_area": round(target_area, 1),
        "target_lat": target_lat,
        "target_lng": target_lng,
        "comp_count": len(comps),
        "comps": [{k: v for k, v in c.items() if k != "ratio_raw"} for c in comps],
        "window": window_txt,
        "window_years": int(sel["years"]) if sel["years"] < 99999 else None,
        "grade_filter": {
            "low": VAL_GRADE_LO, "high": VAL_GRADE_HI,
            "basis": "거래연도 공시지가 ÷ 대상 같은 연도 공시지가",
            "applied": not sel["relaxed"], "relaxed": sel["relaxed"],
        },
        "weight_rule": f"0.5^(경과연수/{VAL_HALF_LIFE_YEARS:g}년) × 1/(1+|ln(대상면적/사례면적)|) 가중 중앙값",
        "candidate_count": probed,
        "self_excluded_count": self_excluded,
        "dropped_count": sel["drop_ratio"] + sel["drop_special"],
        "ratio_outlier_count": sel["drop_ratio"],
        "special_excluded_count": sel["drop_special"],
        "grade_excluded_count": sel["grade_excluded"],
        "no_jiga_count": no_jiga,
        "basis": basis,
        "note": note,
        "disclaimer": disclaimer,
        "reason": "",
    }


def _zigbang_danji_detail(did):
    def _do():
        try:
            r = requests.get(f"https://apis.zigbang.com/apt/danjis/{did}", headers=_zb_headers(True), timeout=5)
            if r.status_code == 200:
                return r.json()
        except Exception:
            pass
        return None
    return _zb_cached(("danji", did), 3600, _do)


def _find_zigbang_danji(items, lat, lng, jkey, building):
    """해당 필지 지번과 같은 직방 단지를 찾는다 (지번 확인이 안 되면 None)."""
    bname = _norm_name((building or {}).get("bld_nm") or "")
    cands = [it for it in items if it.get("_dist", 99) <= 0.6]

    def rank(it):
        nm = _norm_name(it.get("name") or "")
        name_match = bool(bname and (bname in nm or nm in bname))
        return (0 if name_match else 1, it.get("_dist", 99))

    cands.sort(key=rank)
    checked = 0
    for it in cands[:6]:
        nm = _norm_name(it.get("name") or "")
        name_match = bool(bname and (bname in nm or nm in bname))
        if not name_match and checked >= 2:
            continue
        detail = _zigbang_danji_detail(it.get("id"))
        checked += 1
        if detail:
            bunji = str(detail.get("bunji") or "").strip()
            if jkey and bunji == jkey:
                return {"id": it.get("id"), "name": detail.get("name") or it.get("name"), "bunji": bunji}
            if not jkey and name_match:
                return {"id": it.get("id"), "name": detail.get("name") or it.get("name"), "bunji": bunji}
        if checked >= 4:
            break
    return None


# 직방 아파트 단지 매물 카탈로그 거래유형 (tranTypeIn 값 → 표시명)
ZB_DANJI_TRAN_TYPES = (("trade", "매매"), ("charter", "전세"), ("rental", "월세"))


def _zigbang_danji_listings_one(did, tran_type, limit: int = 12):
    """직방 단지 매물 카탈로그(item-catalogs) — 거래유형 1종(매매 trade · 전세 charter · 월세 rental) 조회 (5분 캐시)."""
    def _do():
        try:
            r = requests.get(
                f"https://apis.zigbang.com/apt/danjis/{did}/item-catalogs",
                params={"tranTypeIn": tran_type, "offset": 0, "limit": max(1, min(20, limit))},
                headers=_zb_headers(True),
                timeout=5,
            )
            if r.status_code == 200:
                return r.json()
        except Exception:
            pass
        return None
    return _zb_cached(("danji_cat", did, tran_type, limit), 300, _do)


def _zigbang_danji_listings(did, limit: int = 12):
    """직방 단지 매물을 매매(trade)·전세(charter)·월세(rental) 3종 모두 조회해 통합 반환.

    반환: {"list": [item, ...각 item['tranType'] 포함], "totalCount": 합계,
           "counts": {"매매": n, "전세": n, "월세": n}, "byTran": {tran: total}} · 전부 실패면 None
    """
    merged, counts, by_tran = [], {}, {}
    any_ok = False
    for tran, label in ZB_DANJI_TRAN_TYPES:
        data = _zigbang_danji_listings_one(did, tran, limit)
        if not isinstance(data, dict):
            continue
        any_ok = True
        lst = data.get("list") or []
        total = int(data.get("totalCount") or len(lst))
        by_tran[tran] = total
        counts[label] = total
        for it in lst:
            row = dict(it)
            row.setdefault("tranType", tran)
            merged.append(row)
    if not any_ok:
        return None
    return {
        "list": merged,
        "totalCount": sum(int(v) for v in counts.values()),
        "counts": counts,
        "byTran": by_tran,
    }


def _haversine_m(lat1, lng1, lat2, lng2):
    try:
        r = 6371000.0
        p1, p2 = math.radians(float(lat1)), math.radians(float(lat2))
        dp = p2 - p1
        dl = math.radians(float(lng2) - float(lng1))
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * r * math.asin(min(1.0, math.sqrt(a)))
    except Exception:
        return 999999.0


def _zigbang_store_listings(lat: float, lng: float, radius: int = 700):
    """직방 상가·점포 매물을 반경 내에서 가져온다. 각 매물에 _lat/_lng/_dist_m(대상 좌표와의 거리)을 붙인다."""
    def _do():
        try:
            payload = {
                "상권": [{"lat": lat, "lng": lng, "radius": radius}],
                "domain": "zigbang",
                "shuffle": False,
                "sales_type": "전체",
                "first_floor": False,
                "업종": [],
            }
            r = requests.post(
                "https://apis.zigbang.com/v2/store/article/stores",
                json=payload,
                headers=_zb_headers(False),
                timeout=5,
            )
            if r.status_code != 200:
                return None
            locs = {}
            ids = []
            for sec in (r.json() or []):
                for loc in (sec.get("item_locations") or []):
                    iid = loc.get("item_id")
                    if not iid or iid in locs:
                        continue
                    try:
                        ilat, ilng = float(loc.get("lat")), float(loc.get("lng"))
                    except Exception:
                        ilat = ilng = None
                    locs[iid] = (ilat, ilng)
                    ids.append(iid)
            if not ids:
                return []
            # 해당 필지에 매우 가까운 매물(<=25m)은 앞쪽 60건 제한에서 빠지지 않게 우선 포함
            near_ids = [
                i for i in ids
                if locs[i][0] is not None and _haversine_m(lat, lng, locs[i][0], locs[i][1]) <= 25.0
            ]
            fetch_ids = near_ids + [i for i in ids if i not in near_ids][:max(0, 60 - len(near_ids))]
            items = []
            for i in range(0, len(fetch_ids), 60):
                r2 = requests.post(
                    "https://apis.zigbang.com/v2/store/article/stores/list",
                    json={"item_ids": fetch_ids[i:i + 60]},
                    headers=_zb_headers(False),
                    timeout=5,
                )
                if r2.status_code != 200:
                    return None
                items.extend(r2.json() or [])
            out = []
            for it in items:
                if (it.get("status") or "open") != "open":
                    continue
                ll = locs.get(it.get("item_id"))
                if ll and ll[0] is not None:
                    it = dict(it)
                    it["_lat"], it["_lng"] = ll[0], ll[1]
                    it["_dist_m"] = round(_haversine_m(lat, lng, ll[0], ll[1]), 1)
                out.append(it)
            return out
        except Exception:
            return None

    return _zb_cached(("store", round(lat, 4), round(lng, 4), radius), 300, _do)


# ── 직방 주거(빌라·오피스텔·원룸) 실시간 매물 ──────────────────────────────
#   · apis.zigbang.com/house/property/v1/items/{villas|officetels|onerooms}?geohash=..&salesTypes=..
#   · 목록은 geohash 셀(약 5km) 안 매물 id·좌표만 주고, 상세는 /items/{id}/detail 이 준다.
#   · 상세에 전용면적·보증금/월세·층·지번·PNU가 있어 필지 매칭이 가능하다.
ZB_HOUSE_ITEMS_URL = "https://apis.zigbang.com/house/property/v1/items"


def _zigbang_house_list(kind_key, lat, lng, sales=("전세", "월세", "매매")):
    gh = encode_geohash(lat, lng, 5)
    sm = [s for s in sales if not (kind_key == "onerooms" and s == "매매")]

    def _do():
        try:
            params = [("geohash", gh)] + [("salesTypes", s) for s in sm]
            r = requests.get(
                f"{ZB_HOUSE_ITEMS_URL}/{kind_key}",
                params=params,
                headers=_zb_headers(False),
                timeout=6,
            )
            if r.status_code == 200:
                return (r.json() or {}).get("items") or []
        except Exception:
            pass
        return None

    return _zb_cached(("zb_house_list", kind_key, gh), 300, _do)


def _zigbang_house_detail(iid):
    def _do():
        try:
            r = requests.get(f"{ZB_HOUSE_ITEMS_URL}/{iid}/detail", headers=_zb_headers(False), timeout=6)
            if r.status_code == 200:
                return (r.json() or {}).get("item")
        except Exception:
            pass
        return None

    return _zb_cached(("zb_house_detail", iid), 600, _do)


ZB_HOUSE_URL_SEG = {"villas": "villa", "onerooms": "oneroom", "officetels": "officetel"}


def _map_house_listing(it, label="빌라 매물", kind_key=None, badge=None):
    price = it.get("price") or {}
    res = it.get("residence") or {}
    addr = it.get("address") or {}
    if not kind_key:
        kind_key = "villas" if "빌라" in label else ("officetels" if "오피스텔" in label else "onerooms")
    seg = ZB_HOUSE_URL_SEG.get(kind_key, "villa")
    iid = it.get("id")
    if badge is None:
        badge = "오피스텔" if kind_key == "officetels" else "원룸·빌라"
    return {
        "title": it.get("title") or "",
        "name": (addr.get("jibunAddress") or "").strip() or ((addr.get("addressOrigin") or {}).get("localText") or ""),
        "kind": label,
        "badge": badge,
        "tradeType": it.get("salesType") or "",
        "amount": int(price.get("deposit") or 0),
        "rent": int(price.get("rent") or 0),
        "areaM2": float(res.get("sizeM2") or 0) or 0,
        "supplyM2": float(res.get("sizeContractM2") or 0) or 0,
        "floor": str(res.get("floor") or ""),
        "dong": "",
        "unitNo": str(addr.get("dong") or ""),
        "agentCount": 0,
        "source": "직방",
        "dateText": "직방 실시간",
        "pnu": str(addr.get("pnu") or ""),
        "url": (f"https://www.zigbang.com/home/{seg}/items/{iid}" if iid else ""),
    }


def _zigbang_house_listings(lat, lng, prop_kind, target_pnu="", umd="", radius=300):
    """연립·다세대(빌라·원룸)·단독주택(원룸·빌라)·오피스텔 실시간 매물을 직방 house API에서 가져온다.

    반환: (items, meta) 또는 None(대상 유형 아님).
    · 같은 PNU(같은 건물) 매물을 앞에 두고 scope='exact', 없으면 인근(반경) scope='nearby'.
    · 매물이 없거나 API 실패면 items=[]와 정직한 note.
    """
    kind_keys = {
        "연립·다세대": ["villas", "onerooms"],
        "단독주택": ["villas", "onerooms"],
        "오피스텔": ["officetels"],
    }.get(prop_kind)
    if not kind_keys:
        return None
    labels = {"villas": "빌라 매물", "onerooms": "원룸 매물", "officetels": "오피스텔 매물"}
    badges = {"villas": "원룸·빌라", "onerooms": "원룸·빌라", "officetels": "오피스텔"}
    used_radius = radius
    for rad in (radius, max(radius * 2, 700)):
        used_radius = rad
        cands = []
        seen = set()
        for k in kind_keys:
            for it in (_zigbang_house_list(k, lat, lng) or []):
                iid = it.get("id")
                if not iid or iid in seen:
                    continue
                try:
                    ilat, ilng = float(it.get("lat")), float(it.get("lng"))
                except Exception:
                    continue
                d = _haversine_m(lat, lng, ilat, ilng)
                if d <= rad:
                    seen.add(iid)
                    cands.append((d, k, iid))
        if not cands:
            continue
        cands.sort(key=lambda x: x[0])
        exact_items, near_items = [], []
        for d, k, iid in cands[:18]:
            det = _zigbang_house_detail(iid)
            if not det:
                continue
            if (det.get("status") or "open") != "open":
                continue
            addr = det.get("address") or {}
            pnu = str(addr.get("pnu") or "")
            row = _map_house_listing(det, labels[k], kind_key=k, badge=badges.get(k))
            if target_pnu and pnu == str(target_pnu):
                exact_items.append(row)
            else:
                near_items.append(row)
        items = (exact_items + near_items)[:12]
        if not items:
            continue
        if exact_items:
            nm = (exact_items[0].get("name") or umd or "").strip()
            return items, {
                "available": True,
                "scope": "exact",
                "label": f"{nm} 직방 실시간 매물",
                "source": "직방",
                "total": len(cands),
                "note": "이 필지·건물에 현재 등록된 직방 실시간 매물입니다. 조회 시점에 따라 달라집니다.",
            }
        return items, {
            "available": True,
            "scope": "nearby",
            "label": f"{umd or '인근'} {'원룸·빌라' if prop_kind == '단독주택' else '빌라·원룸·오피스텔'} 매물 (직방 · 반경 {used_radius}m)",
            "source": "직방",
            "total": len(cands),
            "note": "이 필지에 직접 등록된 매물이 아니라 주변 반경의 직방 실시간 임대 매물입니다. 정확한 필지 매물은 네이버 부동산·콘마켓에서도 확인하세요.",
        }
    return [], {
        "available": False,
        "scope": "nearby",
        "label": f"{umd or '인근'} 직방 실시간 매물",
        "source": "직방",
        "total": 0,
        "note": f"반경 {used_radius}m 안에 직방에 등록된 {prop_kind} 매물이 없습니다. 네이버 부동산·콘마켓에서도 확인하세요.",
    }


def _zb_item_url_from_list(it, did=None):
    """직방 아파트 카탈로그 항목 → 실제 작동하는 매물 카탈로그 URL.

    [2026.12.26.7] /home/apt/items/{itemId} 는 작동하지 않는 주소라,
    item에 들어 있는 areaHoId·tranType으로
    https://www.zigbang.com/home/apt/item-catalog?areaHoId={areaHoId}&tranType={tranType}
    를 만든다. areaHoId가 없을 때만 단지 페이지로 안전 폴백.
    """
    area_ho_id = it.get("areaHoId")
    tran = str(it.get("tranType") or "trade").strip() or "trade"
    if area_ho_id:
        return f"https://www.zigbang.com/home/apt/item-catalog?areaHoId={area_ho_id}&tranType={tran}"
    if did:
        return f"https://www.zigbang.com/home/apt/danjis/{did}"
    return ""


def _map_danji_listing(it, dname, did=None):
    rt = it.get("roomTypeTitle") or {}
    tran = it.get("tranType") or "trade"
    return {
        "title": it.get("itemTitle") or "",
        "name": it.get("areaDanjiName") or dname or "",
        "kind": "아파트 매물",
        "badge": "아파트",
        "tradeType": "매매" if tran == "trade" else ("전세" if tran == "charter" else "월세"),
        "amount": int(it.get("depositMin") or 0),
        "rent": int(it.get("rentMin") or 0),
        "areaM2": it.get("sizeM2") or 0,
        "supplyM2": it.get("sizeContractM2") or 0,
        "pyeong": rt.get("p") or "",
        "floor": it.get("floor") or "",
        "dong": it.get("dong") or "",
        "agentCount": int(it.get("itemCount") or 0),
        "source": "직방",
        "dateText": "직방 실시간",
        "url": _zb_item_url_from_list(it, did),
    }


def _map_store_listing(it):
    amount = int(it.get("매매금액") or it.get("보증금액") or 0)
    iid = it.get("item_id")
    return {
        "title": it.get("title") or "",
        "name": it.get("local3") or "",
        "kind": "상가 매물",
        "badge": "상가",
        "tradeType": it.get("sales_title") or it.get("sales_type") or "",
        "amount": amount,
        "rent": int(it.get("월세금액") or 0),
        "premium": int(it.get("권리금액") or 0),
        "areaM2": it.get("size_m2") or 0,
        "floor": it.get("floor") or "",
        "biz": it.get("업종") or "",
        "source": "직방",
        "dateText": "직방 실시간",
        "url": (f"https://www.zigbang.com/home/store/items/{iid}" if iid else ""),
    }


def _no_listing_meta(prop_kind: str = ""):
    if prop_kind == "토지":
        note = "토지 매물은 네이버 부동산·콘마켓에서 확인하세요"
    else:
        note = "현재 이 필지의 공개 매물 연동 전입니다 (네이버 부동산·콘마켓 링크로 확인하세요)"
    return {
        "available": False,
        "scope": "none",
        "label": "",
        "source": "",
        "total": 0,
        "note": note,
    }


FLOOR_RENT_GROUPS = ("지하", "1층", "2층", "3층이상")
FLOOR_RENT_LABELS = {"지하": "지하", "1층": "1층", "2층": "2층", "3층이상": "3층 이상"}
FLOOR_RENT_CAVEAT = (
    "※ 직방 인근 상가 임대 호가 기준 참고 추정치 · 실제 계약가·감정평가액 아님 · 관리비·부가세 별도"
)


def _store_floor_group(f):
    """직방 매물의 층 표기('1층','2층','반지하층','지하3층','6층' 등)를 4개 층군으로 분류."""
    s = str(f or "").strip().lower()
    if not s:
        return None
    if "지하" in s or "반지하" in s or re.fullmatch(r"b\s*\d+", s) or s in ("지", "지층"):
        return "지하"
    m = re.search(r"(\d+)", s)
    if m:
        n = int(m.group(1))
        if n == 1:
            return "1층"
        if n == 2:
            return "2층"
        if n >= 3:
            return "3층이상"
    return None


def _ledger_floor_group(f):
    """건축물대장 층별현황 행(flrGb/flrNo/flrNoNm)을 4개 층군으로 분류."""
    gb = str((f or {}).get("flrGb") or "").strip()
    try:
        n = abs(int((f or {}).get("flrNo") or 0))
    except Exception:
        n = 0
    if "지하" in gb and n > 0:
        return "지하"
    if n > 0 and ("지상" in gb or not gb):
        if n == 1:
            return "1층"
        if n == 2:
            return "2층"
        return "3층이상"
    return _store_floor_group((f or {}).get("flrNoNm"))


def _is_rental_store_item(it):
    """직방 상가 매물 중 임대(월세) + 면적·월세 유효 표본만 사용한다. 매매·전세 제외."""
    if not it:
        return False
    if (it.get("status") or "open") != "open":
        return False
    st = str(it.get("sales_type") or "")
    tt = str(it.get("sales_title") or "")
    if st == "매매" or tt == "매매":
        return False
    if (it.get("매매금액") or 0) > 0:
        return False
    if st != "임대" and tt not in ("월세", "임대"):
        return False
    if (it.get("월세금액") or 0) <= 0:
        return False
    if (it.get("size_m2") or 0) <= 0:
        return False
    return True


def _dedupe_rental_items(items):
    seen = set()
    out = []
    for it in items or []:
        if not _is_rental_store_item(it):
            continue
        try:
            key = (
                str(it.get("floor") or "").strip(),
                round(float(it.get("size_m2") or 0), 2),
                int(it.get("보증금액") or 0),
                int(it.get("월세금액") or 0),
                ("N" if it.get("권리금액") is None else int(it.get("권리금액") or 0)),
                re.sub(r"\s+", "", str(it.get("title") or ""))[:40],
            )
        except Exception:
            key = (it.get("item_id"),)
        if key in seen:
            continue
        seen.add(key)
        out.append(it)
    return out


def _stat_summary(vals):
    if not vals:
        return None
    s = sorted(vals)
    n = len(s)
    out = {"n": n, "median": round(_pct(s, 0.5), 1)}
    if n >= 3:
        out["p25"] = round(_pct(s, 0.25), 1)
        out["p75"] = round(_pct(s, 0.75), 1)
    else:
        out["p25"] = round(float(s[0]), 1)
        out["p75"] = round(float(s[-1]), 1)
    return out


def _build_floor_stats(items):
    """층군별 평당 보증금·월세·권리금 통계(만원/평). 권리금은 무권리(0)와 유권리(>0)·미상(None) 구분."""
    by_group = {}
    for it in _dedupe_rental_items(items):
        g = _store_floor_group(it.get("floor"))
        if not g:
            continue
        area = float(it.get("size_m2") or 0)
        py = area / 3.3058
        if py <= 0:
            continue
        rec = by_group.setdefault(
            g, {"dep": [], "rent": [], "prem_pos": [], "prem_zero": 0, "prem_none": 0}
        )
        rec["dep"].append(float(it.get("보증금액") or 0) / py)
        rec["rent"].append(float(it.get("월세금액") or 0) / py)
        p = it.get("권리금액")
        if p is None:
            rec["prem_none"] += 1
        elif float(p) > 0:
            rec["prem_pos"].append(float(p) / py)
        else:
            rec["prem_zero"] += 1
    stats = {}
    for g, rec in by_group.items():
        prem = _stat_summary(rec["prem_pos"])
        known = rec["prem_zero"] + len(rec["prem_pos"])
        stats[g] = {
            "n": len(rec["dep"]),
            "dep": _stat_summary(rec["dep"]),
            "rent": _stat_summary(rec["rent"]),
            "prem": prem,
            "premPosN": len(rec["prem_pos"]),
            "premZeroN": rec["prem_zero"],
            "premNoneN": rec["prem_none"],
            "premKnownN": known,
            "premZeroPct": (round(rec["prem_zero"] * 100.0 / known) if known else None),
        }
    return stats


def _zigbang_store_detail(iid):
    def _do():
        try:
            r = requests.get(
                f"https://apis.zigbang.com/v2/store/article/stores/{iid}",
                headers=_zb_headers(False),
                timeout=5,
            )
            if r.status_code == 200:
                return (r.json() or {}).get("item")
        except Exception:
            pass
        return None
    return _zb_cached(("store_detail", iid), 600, _do)


def _own_listing_match(it, building, dist_m):
    """대상 필지·건물 자체의 매물인지 판별. 25m 이내 + 건물 일치(건물명/사용승인일/층수) 확인."""
    if dist_m is None or dist_m > 25.0:
        return None
    detail = _zigbang_store_detail(it.get("item_id")) or it
    desc = str(detail.get("description") or "")
    text = f"{it.get('title') or ''} {desc}"
    b = building or {}
    bname = _norm_name(b.get("bld_nm") or "")
    name_hit = bool(bname and len(bname) >= 2 and bname in _norm_name(text))
    m = re.search(r"사용승인일\s*[:：]?\s*(\d{4})[-.\s]?(\d{2})[-.\s]?(\d{2})", desc)
    apr = "".join(m.groups()) if m else ""
    ledger_apr = re.sub(r"\D", "", str(b.get("use_apr_day") or ""))[:8]
    apr_hit = bool(apr and ledger_apr and apr == ledger_apr)
    apr_conflict = bool(apr and ledger_apr and apr != ledger_apr)
    try:
        grnd = int(b.get("grnd_flr") or 0)
    except Exception:
        grnd = 0
    m2 = re.search(r"(\d+)", str(detail.get("floor_all") or ""))
    flr_tot = int(m2.group(1)) if m2 else 0
    floor_hit = bool(grnd and flr_tot and flr_tot == grnd)
    if b:
        if apr_conflict:
            return None
        if name_hit:
            return f"건물명 일치 · 좌표 {dist_m:.0f}m"
        if apr_hit:
            return f"사용승인일 일치 · 좌표 {dist_m:.0f}m"
        if floor_hit and dist_m <= 20:
            return f"지상 {grnd}층 일치 · 좌표 {dist_m:.0f}m"
        if dist_m <= 10:
            return f"좌표 {dist_m:.0f}m 초근접"
        return None
    if dist_m <= 15:
        return f"좌표 {dist_m:.0f}m 이내(건축물대장 미조회)"
    return None


def _own_listing_row(it):
    area = float(it.get("size_m2") or 0)
    prem = it.get("권리금액")
    return {
        "floorGroup": _store_floor_group(it.get("floor")) or "",
        "floor": it.get("floor") or "",
        "areaM2": round(area, 2),
        "pyeong": round(area / 3.3058, 1),
        "deposit": int(it.get("보증금액") or 0),
        "rent": int(it.get("월세금액") or 0),
        "premium": (None if prem is None else int(prem or 0)),
        "tradeType": it.get("sales_title") or "월세",
        "biz": it.get("업종") or "",
        "title": it.get("title") or "",
        "distM": round(float(it.get("_dist_m") or 0), 1),
        "match": it.get("_match") or "",
    }


def _floor_rent_row(g, st, area_m2, labels, sample_radius, supplement, own_rows):
    py = (area_m2 / 3.3058) if area_m2 else None
    row = {
        "floor": g,
        "label": FLOOR_RENT_LABELS.get(g, g),
        "ledgerLabels": labels or "",
        "areaM2": round(area_m2, 2) if area_m2 else None,
        "pyeong": round(py, 1) if py else None,
        "sampleN": (st or {}).get("n", 0),
        "sampleRadius": sample_radius,
        "supplement": supplement,
        "ownListings": own_rows,
        "hasOwn": bool(own_rows),
        "noSample": st is None,
    }
    if st:
        row.update({
            "depositPerPyeong": st["dep"]["median"],
            "depositP25": st["dep"]["p25"],
            "depositP75": st["dep"]["p75"],
            "rentPerPyeong": st["rent"]["median"],
            "rentP25": st["rent"]["p25"],
            "rentP75": st["rent"]["p75"],
            "premiumPerPyeong": (st["prem"]["median"] if st["prem"] else None),
            "premiumP25": (st["prem"]["p25"] if st["prem"] else None),
            "premiumP75": (st["prem"]["p75"] if st["prem"] else None),
            "premiumPosN": st["premPosN"],
            "premiumZeroN": st["premZeroN"],
            "premiumNoneN": st["premNoneN"],
            "premiumZeroPct": st["premZeroPct"],
        })
        if py:
            row["estDeposit"] = round(st["dep"]["median"] * py)
            row["estDepositLow"] = round(st["dep"]["p25"] * py)
            row["estDepositHigh"] = round(st["dep"]["p75"] * py)
            row["estRent"] = round(st["rent"]["median"] * py)
            row["estRentLow"] = round(st["rent"]["p25"] * py)
            row["estRentHigh"] = round(st["rent"]["p75"] * py)
            if st["prem"]:
                row["estPremium"] = round(st["prem"]["median"] * py)
                row["estPremiumLow"] = round(st["prem"]["p25"] * py)
                row["estPremiumHigh"] = round(st["prem"]["p75"] * py)
            elif st["premKnownN"] > 0:
                # 권리금 있는 매물이 없으면 무권리 0원
                row["estPremium"] = 0
            else:
                row["estPremium"] = None
    return row


def compute_floor_rent(lat, lng, prop_kind, floors=None, building=None):
    """직방 상가·점포 실시간 임대 호가로 층별 적정 보증금·월세·권리금을 추정한다.

    - 전국 어느 지번이든 해당 좌표(lat,lng) 기준으로 실시간 조회(서버 캐시 5분).
    - 아파트는 상가 추정 대상이 아니므로 None.
    - 건물이 없는 토지(prop_kind == "토지")는 층별 임대 추정 대상이 아니므로 None
      (신축 가정 임대 시세는 사업성 분석에서 확인).
    - 반경 700m 우선, 유효 임대 표본이 10건 미만이면 1500m로 확대.
    - 해당 필지·건물 자체의 매물(좌표 25m 이내 + 건물 일치)은 '현재 호가'로 우선 표시하고 주변 중앙값에서 제외.
    """
    if prop_kind not in ("상업·업무", ""):
        return None
    try:
        lat = float(lat)
        lng = float(lng)
    except Exception:
        return None
    if not (lat and lng):
        return None

    def _split(items):
        own, other = [], []
        for it in items or []:
            if not _is_rental_store_item(it):
                continue
            m = _own_listing_match(it, building, it.get("_dist_m"))
            if m:
                it2 = dict(it)
                it2["_match"] = m
                own.append(it2)
            else:
                other.append(it)
        return own, other

    data700 = _zigbang_store_listings(lat, lng, 700) or []
    own700, other700 = _split(data700)
    stats700 = _build_floor_stats(other700)
    total700 = len(_dedupe_rental_items(other700))

    data1500 = None
    own1500 = other1500 = stats1500 = None

    radius = 700
    own = own700
    other = other700
    stats = stats700
    if total700 < 10:
        data1500 = _zigbang_store_listings(lat, lng, 1500) or []
        own1500, other1500 = _split(data1500)
        stats1500 = _build_floor_stats(other1500)
        if len(_dedupe_rental_items(other1500)) > total700:
            radius = 1500
            own = own1500
            other = other1500
            stats = stats1500

    def _ensure_1500():
        nonlocal data1500, own1500, other1500, stats1500
        if data1500 is None:
            data1500 = _zigbang_store_listings(lat, lng, 1500) or []
            own1500, other1500 = _split(data1500)
            stats1500 = _build_floor_stats(other1500)
        return stats1500 or {}

    rentals = _dedupe_rental_items(other)
    floor_known_n = sum(s["n"] for s in stats.values())
    own_rows_all = [_own_listing_row(it) for it in own]

    # 제외 내역(투명성 기록)
    raw_count = len(data700)
    sale_excluded = sum(1 for it in data700 if str(it.get("sales_type") or "") == "매매" or str(it.get("sales_title") or "") == "매매")

    ledger = floors or []
    rows = []
    agg = {}
    for f in ledger:
        g = _ledger_floor_group(f)
        if not g:
            continue
        try:
            a = float(f.get("area") or 0)
        except Exception:
            a = 0.0
        if a <= 0:
            continue
        rec = agg.setdefault(g, {"area": 0.0, "labels": []})
        rec["area"] += a
        nm = str(f.get("flrNoNm") or f.get("flrNo") or g).strip()
        if nm and nm not in rec["labels"]:
            rec["labels"].append(nm)

    if agg:
        mode = "building"
        for g in FLOOR_RENT_GROUPS:
            if g not in agg:
                continue
            st = stats.get(g)
            sr = radius
            supp = False
            if st is None and radius == 700:
                st15 = _ensure_1500().get(g)
                if st15:
                    st = st15
                    sr = 1500
                    supp = True
            own_g = [o for o in own_rows_all if o["floorGroup"] == g]
            rows.append(_floor_rent_row(g, st, agg[g]["area"], ", ".join(agg[g]["labels"]), sr, supp, own_g))
    else:
        mode = "land_only" if prop_kind == "토지" else "area_only"
        for g in FLOOR_RENT_GROUPS:
            st = stats.get(g)
            sr = radius
            supp = False
            own_g = [o for o in own_rows_all if o["floorGroup"] == g]
            if st is None and not own_g:
                continue
            rows.append(_floor_rent_row(g, st, None, "", sr, supp, own_g))

    kst = time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600))
    if mode == "land_only":
        note = "건축물 없음(토지) · 인근 상권 층별 평당 임대 호가 참고 표입니다."
    elif mode == "area_only":
        note = "건축물대장 층별현황이 없는 지역이라 인근 상권 층별 평당 임대 호가 참고 표로 표시합니다."
    else:
        note = "각 층 면적(건축물대장) × 인근 상권 층별 평당 임대 호가 중앙값으로 계산했습니다."

    return {
        "available": True,
        "mode": mode,
        "source": "직방 상가·점포 임대 호가",
        "basisTime": kst,
        "radius": radius,
        "expanded": radius != 700,
        "sampleN": len(rentals),
        "floorKnownN": floor_known_n,
        "rawN": raw_count,
        "saleExcludedN": sale_excluded,
        "ownN": len(own_rows_all),
        "ownListings": own_rows_all,
        "rows": rows,
        "note": note,
        "caveat": FLOOR_RENT_CAVEAT,
    }


def _apt_commercial_info(lat, lng, stores, floors, pnu="", umd=""):
    """아파트 단지 필지에 상가 정보(입점 업체·대장 상가 층·주변 상가 매물·인근 상가 실거래)가 있으면 분리 표시용으로 모은다.

    · stores: 소상공인시장진흥공단 상가(상권)정보 입점 업체(같은 PNU)
    · shop_floors: 건축물대장 층별현황 중 상가(근린생활시설·판매시설 등) 층 면적
    · listings: 직방 상가·점포 매물 중 반경 300m 안 참고 매물
    · 셋 다 없으면 None (index 에서 스위치를 숨김)
    """
    if lat is None or lng is None:
        return None
    store_list = []
    for s in (stores or []):
        store_list.append({
            "name": s.get("bizesNm") or "",
            "category": s.get("category") or "",
            "floor": s.get("floor") or "",
            "ho": s.get("ho") or "",
            "road": s.get("rdnmAdr") or "",
        })
    shop_floors, shop_area = [], 0.0
    for f in (floors or []):
        if _classify_floor_use(f) != "commercial":
            continue
        try:
            area = float(f.get("area") or 0)
        except Exception:
            area = 0.0
        shop_floors.append({
            "floor": f.get("flrNoNm") or "",
            "use": f.get("etcPurps") or f.get("mainPurps") or "",
            "area": round(area, 1),
        })
        shop_area += area
    listings = []
    raw = _zigbang_store_listings(lat, lng, radius=300) or []
    raw = sorted(raw, key=lambda x: (x.get("_dist_m") if x.get("_dist_m") is not None else 99999))
    for it in raw:
        d = it.get("_dist_m")
        if d is None or d > 300:
            continue
        row = _map_store_listing(it)
        row["dist_m"] = round(float(d), 1)
        listings.append(row)
    listings = listings[:6]
    # 인근 상가 실거래 — 핀테이트 주변 상업·업무 매매 실거래(반경 500m). 실거래 탭 [🏪 단지 내 상가] 보기에 사용
    trades = []
    try:
        ft = _fintate_nearby_items(lat, lng, "상업·업무", umd=umd or "", target_pnu=pnu or "") or []
        for t in ft:
            if float(t.get("dist_m") or 0) <= 500:
                trades.append(t)
        trades = trades[:10]
    except Exception:
        trades = []
    trades_meta = {
        "available": bool(trades),
        "total": len(trades),
        "source": "핀테이트 실시간 주변거래(반경 500m) · 국토교통부 상업·업무 실거래",
        "label": "단지 인근 상가 실거래 참고 (반경 500m)",
        "note": (
            "단지 안 상가가 아니라 반경 500m 안 상업·업무 건물의 실제 매매 실거래입니다."
            if trades else "반경 500m 안에 확인된 상업·업무 실거래가 없습니다."
        ),
    }
    if not (store_list or shop_floors or listings or trades):
        return None
    listing_meta = {
        "available": bool(listings),
        "scope": "nearby",
        "label": "단지 인근 상가 매물 참고 (직방 · 반경 300m)",
        "source": "직방",
        "total": len(listings),
        "note": (
            "단지 안 상가 매물이 아니라 반경 300m 안의 직방 상가 매물입니다. 실제 단지 내 상가 매물은 네이버 부동산·콘마켓에서도 확인하세요."
            if listings else "반경 300m 안에 직방에 등록된 상가 매물이 없습니다."
        ),
    }
    # [2026.12.27.2] 단지 내 상가 탭의 층→호실 선택 시 같은 층 상가 임대 호가를 보여 줄 참고 추정.
    shop_floor_rent = None
    if shop_floors:
        try:
            cf = [f for f in (floors or []) if _classify_floor_use(f) == "commercial"]
            shop_floor_rent = compute_floor_rent(lat, lng, "상업·업무", floors=cf, building=None)
        except Exception:
            shop_floor_rent = None
    return {
        "available": True,
        "stores": store_list,
        "shop_floors": shop_floors,
        "shop_area_m2": round(shop_area, 1),
        "floor_rent": shop_floor_rent,
        "listings": listings,
        "listing_meta": listing_meta,
        "trades": trades,
        "trades_meta": trades_meta,
        "stores_source": "소상공인시장진흥공단 상가(상권)정보",
        "floors_source": "건축물대장 층별현황",
    }


def build_listings(lat, lng, prop_kind, jkey, building, danji_items, umd, danji=None, target_pnu="", floors=None, shop_house=None):
    """직방에서 실제 등록 매물을 가져온다. 지번이 맞는 단지·주변만, 없으면 빈 목록."""
    if prop_kind == "아파트" and (danji or danji_items):
        if not danji:
            danji = _find_zigbang_danji(danji_items, lat, lng, jkey, building)
        if danji:
            data = _zigbang_danji_listings(danji["id"])
            if data:
                raw_list = data.get("list") or []
                items = [_map_danji_listing(it, danji["name"], did=danji["id"]) for it in raw_list]
                total = int(data.get("totalCount") or len(raw_list))
                counts = data.get("counts") or {}
                return items, {
                    "available": bool(items),
                    "scope": "exact",
                    "label": f"{danji['name']} 단지 매매·전세·월세 매물 (직방 · 실시간)",
                    "source": "직방",
                    "total": total,
                    "counts": counts,
                    "danji_url": f"https://www.zigbang.com/home/apt/danjis/{danji['id']}",
                    "note": "직방에 현재 등록된 실제 매매·전세·월세 매물입니다. 조회 시점에 따라 달라집니다.",
                }
            return [], {
                "available": False,
                "scope": "exact",
                "label": f"{danji['name']} 단지 매매·전세·월세 매물 (직방 · 실시간)",
                "source": "직방",
                "total": 0,
                "note": "이 단지에 현재 직방 매물이 등록되어 있지 않습니다.",
            }
    elif prop_kind in ("연립·다세대", "오피스텔", "단독주택"):
        # 직방 house API: 빌라(villas)·원룸(onerooms)·오피스텔(officetels) 실시간 매물
        res = _zigbang_house_listings(lat, lng, prop_kind, target_pnu=target_pnu, umd=umd)
        if res:
            return res
    elif prop_kind == "토지":
        # 국내 공개 API에는 전국 토지 매물 연동처가 없다. 토지 필지에서 엉뚱한 주변 상가 매물을
        # 내려보내지 않고, 안내 문구만 깔끔하게 보여 준다(listings: []).
        return [], {
            "available": False,
            "scope": "none",
            "label": "토지 매물",
            "source": "",
            "total": 0,
            "note": "토지 매물은 네이버 부동산·콘마켓에서 확인하세요",
        }
    elif prop_kind == "상업·업무":
        radius = 700
        raw_list = _zigbang_store_listings(lat, lng, radius=radius)
        store_items = []
        if raw_list:
            raw_list = sorted(
                raw_list,
                key=lambda x: 0 if (x.get("sales_title") == "매매" or (x.get("매매금액") or 0) > 0) else 1,
            )
            store_items = [_map_store_listing(it) for it in raw_list[:10]]
        if shop_house and shop_house.get("is_shop_house"):
            # 상가주택: 상가 매물에 더해 직방 원룸·빌라(주거) 임대 매물도 함께 조회해 구분 배지로 보여 준다
            hres = _zigbang_house_listings(lat, lng, "단독주택", target_pnu=target_pnu, umd=umd)
            house_items = (hres[0] if hres else []) or []
            house_meta = (hres[1] if hres else None) or {}
            items = house_items + store_items
            if items:
                house_exact = house_meta.get("scope") == "exact"
                note_parts = []
                if house_items:
                    note_parts.append(
                        (f"이 필지에 등록된 직방 주거(원룸·빌라) 임대 매물 {len(house_items)}건" if house_exact
                         else f"반경 300m 안 직방 주거(원룸·빌라) 임대 매물 {len(house_items)}건(주변 참고)")
                    )
                else:
                    note_parts.append("반경 300m 안에 직방 주거(원룸·빌라) 임대 매물이 없습니다")
                if store_items:
                    note_parts.append(f"인근 상가 매물 {len(store_items)}건(반경 {radius}m · 참고)")
                else:
                    note_parts.append("상가 매물은 확인되지 않았습니다")
                return items, {
                    "available": True,
                    "scope": "exact" if house_exact else "nearby",
                    "label": f"{umd} 상가주택 임대·상가 매물 (직방 · 실시간)",
                    "source": "직방",
                    "total": len(items),
                    "badges": ["원룸·빌라", "상가"],
                    "house_scope": house_meta.get("scope") or "",
                    "note": ", ".join(note_parts) + ". 조회 시점에 따라 달라집니다.",
                }
        if store_items:
            return store_items, {
                "available": True,
                "scope": "nearby",
                "label": f"{umd} 인근 상가 매물 참고 (직방 · 반경 {radius}m)",
                "source": "직방",
                "total": len(raw_list),
                "note": "이 필지에 직접 등록된 매물이 아니라 주변 상가 매물입니다. 정확한 필지 매물은 네이버 부동산·콘마켓에서 확인하세요.",
            }
    return [], _no_listing_meta(prop_kind)


def get_bcode_for_address(addr: str):
    # Extract 시군구 + 동/읍/면 (e.g., "양산시 평산동", "동래구 사직동")
    m = re.search(r"([가-힣]+(?:시|군|구))\s+([가-힣0-9]+(?:동|읍|면))", addr or "")
    if not m:
        return None
    area_q = f"{m.group(1)} {m.group(2)}"
    try:
        r = requests.get(
            "https://apis.zigbang.com/v2/search",
            params={"leaseYn": "N", "q": area_q, "serviceType": "아파트"},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=5,
        ).json()
        for it in r.get("items", []):
            if it.get("type") == "address" and len(str(it.get("id", ""))) == 10:
                return str(it["id"])
    except Exception:
        pass
    return None


def fetch_eum_land(resolved_addr: str, query: str):
    bcode = get_bcode_for_address(resolved_addr) or get_bcode_for_address(query)
    if not bcode:
        return None
    jkey = extract_jibun(query) or extract_jibun(resolved_addr)
    if not jkey:
        return None
    parts = jkey.split("-")
    bun = parts[0].zfill(4)
    ji = (parts[1] if len(parts) > 1 else "0").zfill(4)
    land_gbn = "2" if re.search(r"(?:동|읍|면|리)\s*산", query + " " + (resolved_addr or "")) else "1"
    pnu = f"{bcode}{land_gbn}{bun}{ji}"
    try:
        params = {
            "mode": "search",
            "selSido": pnu[:2],
            "selSgg": pnu[2:5],
            "selUmd": pnu[5:8],
            "selRi": pnu[8:10],
            "landGbn": pnu[10],
            "bobn": pnu[11:15],
            "bubn": pnu[15:19],
            "pnu": pnu,
            "isNoScr": "script",
        }
        r = requests.get(
            "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp",
            params=params,
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=8,
        )
        txt = re.sub(r"<script.*?</script>|<style.*?</style>", " ", r.text, flags=re.S)
        txt = re.sub(r"&nbsp;", " ", txt)
        txt = re.sub(r"<[^>]+>", " ", txt)
        txt = re.sub(r"\s+", " ", txt)
        m_loc = re.search(r"소재지\s+([가-힣0-9\s\-]+?)\s+지목", txt)
        m_jimok = re.search(r"지목\s+([가-힣]+)\s+\?", txt)
        m_area = re.search(r"면적\s+([\d,\.]+)\s*㎡", txt)
        m_zone = re.search(
            r"「국토의 계획 및 이용에 관한 법률」\s*에 따른 지역ㆍ지구등\s+([가-힣0-9,\s]+?)\s+(?:닫기|다른 법령)",
            txt,
        )
        zone_raw = m_zone.group(1).strip() if m_zone else ""
        # Deduplicate repeated zone token (e.g. "자연녹지지역 자연녹지지역")
        zone_parts = list(dict.fromkeys(zone_raw.split())) if zone_raw else []
        # 괄호·날짜가 붙은 지역(예: '제3종일반주거지역(2023-10-12)')이나 '도시지역'이 먼저 나오는 경우까지 정확히 잡도록
        # 토지이음 지역·지구등 목록(present_mark1)의 표준 용도지역명을 우선 쓴다.
        try:
            marks1 = _parse_eum_marks(r.content.decode("euc-kr", "replace"), "present_mark1")
            canon_zone = _canonical_zone(*marks1)
        except Exception:
            canon_zone = None
        zone_out = canon_zone or (" · ".join(zone_parts) if zone_parts else None)
        area_val = float(m_area.group(1).replace(",", "")) if m_area else None

        # Fetch year-by-year official land price (개별공시지가)
        jiga_rows = []
        try:
            rj = requests.get(
                "https://www.eum.go.kr/web/ar/lu/luLandDetYearAjax.jsp",
                params={"pnu": pnu},
                headers={"User-Agent": "Mozilla/5.0", "Referer": "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp"},
                timeout=6,
            )
            if rj.status_code == 200:
                raw_rows = re.findall(r"<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>", rj.text, re.S)
                for ym_raw, p_raw in raw_rows:
                    ym_clean = re.sub(r"<[^>]+>|\s+", " ", ym_raw).strip()
                    p_digits = re.sub(r"[^\d]", "", p_raw)
                    if ym_clean and p_digits:
                        jiga_rows.append({"ym": ym_clean, "won": int(p_digits)})
        except Exception:
            pass

        jiga_rows.sort(key=lambda x: x["ym"])
        cur_won = jiga_rows[-1]["won"] if jiga_rows else None
        trend_man = [round(x["won"] / 10000, 2) for x in jiga_rows[-25:]]
        trend_labels = [x["ym"][:4] for x in jiga_rows[-25:]]

        loc_out = m_loc.group(1).strip() if m_loc else None
        jimok_out = m_jimok.group(1).strip() if m_jimok else None
        road_side_out = None
        fallback_note = None
        if not area_val or not jimok_out or not zone_out or not cur_won:
            fb = _fintate_land_fallback(pnu)
            used_fb = False
            if not loc_out and fb.get("loc"):
                loc_out = fb["loc"]; used_fb = True
            if not jimok_out and fb.get("jimok"):
                jimok_out = fb["jimok"]; used_fb = True
            if not area_val and fb.get("area"):
                area_val = fb["area"]; used_fb = True
            if not zone_out and fb.get("zone"):
                zone_out = fb["zone"]; used_fb = True
            if not cur_won and fb.get("official_won"):
                cur_won = fb["official_won"]; used_fb = True
            if fb.get("road_side"):
                road_side_out = fb["road_side"]
            if used_fb:
                fallback_note = "토지이음 일시 장애로 핀테이트 공적자료 기반 백업 표시"

        return {
            "pnu": pnu,
            "loc": loc_out,
            "jimok": jimok_out,
            "area": area_val,
            "zone": zone_out,
            "road_side": road_side_out,
            "official_won": cur_won,
            "official_ym": jiga_rows[-1]["ym"] if jiga_rows else None,
            "trend": trend_man if len(trend_man) >= 2 else None,
            "trend_labels": trend_labels if len(trend_labels) >= 2 else None,
            "fallback_note": fallback_note,
            "eum_url": f"https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?mode=search&selSido={pnu[:2]}&selSgg={pnu[2:5]}&selUmd={pnu[5:8]}&selRi={pnu[8:10]}&landGbn={pnu[10]}&bobn={pnu[11:15]}&bubn={pnu[15:19]}&pnu={pnu}",
        }
    except Exception:
        return None


LAND_ACT_TTL_SEC = 7 * 86400
LAND_ACT_PARTIAL_TTL_SEC = 900

# ---------------------------------------------------------------------------
# 지자체 조례 근거 추출 + 법제처 공식 OPEN LAW MCP (https://www.law.go.kr/lawmcp)
# ---------------------------------------------------------------------------
LAW_MCP_URL = "https://www.law.go.kr/lawmcp"
LAW_MCP_HEADERS = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "User-Agent": "BibiMapExplorer/1.0",
}
LAW_MCP_TTL_SEC = 7 * 86400


def _law_mcp_call(tool_name, arguments, timeout=8):
    """법제처 OPEN LAW MCP tools/call → result.content[0].text(JSON 문자열)을 dict로 돌려준다."""
    body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": tool_name, "arguments": arguments},
    }
    r = requests.post(LAW_MCP_URL, headers=LAW_MCP_HEADERS, json=body, timeout=timeout)
    if r.status_code != 200:
        raise RuntimeError(f"law mcp HTTP {r.status_code}")
    ctype = (r.headers.get("content-type") or "").lower()
    if "text/event-stream" in ctype:
        payload = None
        for line in r.text.splitlines():
            line = line.strip()
            if line.startswith("data:"):
                try:
                    payload = json.loads(line[5:].strip())
                except Exception:
                    continue
        if payload is None:
            raise RuntimeError("law mcp SSE parse error")
    else:
        payload = r.json()
    if isinstance(payload, dict) and payload.get("error"):
        raise RuntimeError(f"law mcp error: {payload.get('error')}")
    for c in (payload.get("result") or {}).get("content") or []:
        if isinstance(c, dict) and c.get("type") == "text" and c.get("text"):
            try:
                return json.loads(c["text"])
            except Exception:
                return {"text": c["text"]}
    return {}


def _law_url_for_ordinance(mst):
    return f"https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq={mst}"


def _norm_law_key(s):
    return re.sub(r"\s+", "", s or "")


def _law_card_from(card):
    card = card or {}
    return {
        "law_name": card.get("이름") or "",
        "region": card.get("지자체") or "",
        "kind": card.get("종류") or "",
        "effective_date": card.get("시행일자") or "",
        "promulgation_date": card.get("공포일자") or "",
        "promulgation_no": card.get("공포번호") or "",
        "revision_type": card.get("제개정") or "",
        "department": card.get("담당부서") or "",
        "phone": card.get("전화번호") or "",
        "mst": str(card.get("자치법규일련번호") or ""),
    }


def _law_find_ordinance(name: str, timeout: float = 6.0):
    """조례명 → 법제처 자치법규 매칭 메타(7일 캐시). 통신 실패는 예외로 올리고, 못 찾으면 found False."""
    nm = (name or "").strip()
    if not nm:
        return {"found": False}
    norm = _norm_law_key(nm)
    ckey = f"law_ord_find:{norm}"
    hit = _cache_read(ckey, LAW_MCP_TTL_SEC)
    if hit is not None:
        return hit
    miss_key = f"law_ord_miss:{norm}"
    if _cache_read(miss_key, 6 * 3600) is not None:
        return {"found": False}
    data = _law_mcp_call("search_ordinances", {"query": nm, "display": 100}, timeout=timeout)
    rows = data.get("자치법규") or []
    pick = None
    match = ""
    exact = [r for r in rows if _norm_law_key(r.get("자치법규명")) == norm]
    if exact:
        want_kind = "규칙" if norm.endswith("시행규칙") else "조례"
        exact.sort(key=lambda r: 0 if (r.get("종류") == want_kind) else 1)
        pick, match = exact[0], "exact"
    else:
        cands = []
        for r in rows:
            n = _norm_law_key(r.get("자치법규명"))
            if n and (norm in n or n in norm):
                cands.append((abs(len(n) - len(norm)), r))
        if cands:
            cands.sort(key=lambda x: x[0])
            pick, match = cands[0][1], "similar"
    if not pick:
        _cache_write(miss_key, {"none": True})
        return {"found": False}
    mst = str(pick.get("자치법규일련번호") or "")
    meta = {
        "found": True,
        "mst": mst,
        "law_name": pick.get("자치법규명") or nm,
        "region": pick.get("지자체") or "",
        "law_kind": pick.get("종류") or "",
        "effective_date": pick.get("시행일자") or "",
        "promulgation_date": pick.get("공포일자") or "",
        "revision_type": pick.get("제개정구분") or "",
        "url": _law_url_for_ordinance(mst),
        "match": match,
    }
    _cache_write(ckey, meta)
    return meta


def _enrich_ordinances_law_mcp(ordinances, budget: float):
    """조례명별 법제처 매칭 메타를 병렬로 붙인다. 법제처가 느리거나 실패해도 조용히 건너뛴다.

    반환값: 통신 실패·시간 부족으로 메타를 못 붙인 조례가 있으면 True(짧은 TTL로만 캐시).
    """
    names = list(dict.fromkeys(o["law_name"] for o in ordinances if o.get("law_name")))
    if not names:
        return False
    if budget < 1.2:
        return True
    per_timeout = max(1.0, min(8.0, budget - 0.3))

    def _safe(nm):
        try:
            return _law_find_ordinance(nm, timeout=per_timeout)
        except Exception:
            return {"error": True}

    metas = {}
    try:
        with ThreadPoolExecutor(max_workers=min(4, len(names))) as ex:
            for nm, res in zip(names, ex.map(_safe, names)):
                metas[nm] = res or {"error": True}
    except Exception:
        return True
    pending = False
    for o in ordinances:
        m = metas.get(o["law_name"]) or {}
        if m.get("error"):
            pending = True
            continue
        if not m.get("found"):
            o["mst"] = None
            o["match"] = "none"
            continue
        o.update({
            "mst": m.get("mst"),
            "matched_name": m.get("law_name"),
            "region": m.get("region"),
            "law_kind": m.get("law_kind"),
            "effective_date": m.get("effective_date"),
            "promulgation_date": m.get("promulgation_date"),
            "revision_type": m.get("revision_type"),
            "url": m.get("url"),
            "match": m.get("match"),
        })
    return pending


_EUM_ORD_LINK_RE = re.compile(
    r'<a[^>]*onclick="show_detail\(this,\s*\'([^\']*)\',\s*\'([^\']*)\',\s*\'([^\']*)\',\s*\'([^\']*)\',\s*\'[^\']*\',\s*\'[^\']*\',\s*\'[^\']*\',\s*\'[^\']*\'\s*\);"[^>]*>(.*?)</a>'
    r'(?:\s*<span class="mblock">(.*?)</span>)?',
    re.S,
)


def _eum_label_from_code(gubun, jo_code):
    code = re.sub(r"\D", "", jo_code or "")
    if len(code) < 4:
        return ""
    main, branch = int(code[:4]), int(code[4:6] or "0")
    if gubun == "1":
        return f"별표{main}"
    if gubun == "2":
        return f"부칙{main if main else ''}"
    if gubun == "0":
        return f"제{main}조" + (f"의{branch}" if branch else "")
    return ""


def _parse_eum_ordinances(page: str):
    """토지이음 luLandDet.jsp 본문에서 지자체 조례 근거(font_blue show_detail 링크)를 추출·정규화한다."""
    out = []
    by_name = {}
    for m in _EUM_ORD_LINK_RE.finditer(page):
        eum_code, jo_code, gubun, jdate = m.group(1), m.group(2), m.group(3), m.group(4)
        inner = m.group(5) or ""
        desc = _strip_tags(m.group(6) or "").strip()
        ms = re.search(r"<strong([^>]*)>(.*?)</strong>(.*)", inner, re.S)
        if not ms:
            continue
        cls, name_raw, tail_raw = ms.group(1), ms.group(2), ms.group(3)
        if "font_blue" not in cls:
            continue
        law_name = re.sub(r"\s+", " ", _strip_tags(name_raw)).strip()
        tail = re.sub(r'<span[^>]*class="blind"[^>]*>.*?</span>', " ", tail_raw, flags=re.S)
        label = re.sub(r"\s+", "", _strip_tags(tail))
        if not law_name:
            continue
        if not label:
            label = _eum_label_from_code(gubun, jo_code)
        if not label:
            continue
        if label.startswith("별표"):
            kind = "attached"
        elif re.match(r"^제?\d+조", label):
            kind = "article"
        elif label.startswith("부칙"):
            kind = "addendum"
        else:
            kind = "other"
        title = ""
        if desc.startswith("(") and desc.endswith(")"):
            title = desc[1:-1].strip()
        elif desc:
            title = desc
        if law_name not in by_name:
            ent = {"law_name": law_name, "eum_code": eum_code, "articles": [], "_seen": set()}
            by_name[law_name] = ent
            out.append(ent)
        ent = by_name[law_name]
        if label in ent["_seen"]:
            continue
        ent["_seen"].add(label)
        ent["articles"].append({"label": label, "kind": kind, "title": title})
    for ent in out:
        ent.pop("_seen", None)
    return out


def _parse_jo_label(label: str):
    """'제30조' → ('article','30'), '제2조의2' → ('article','2의2'), '별표6' → ('attached','6')"""
    s = re.sub(r"\s+", "", label or "")
    m = re.match(r"^별표(\d+)(?:의(\d+))?$", s)
    if m:
        return "attached", m.group(1) + (f"의{m.group(2)}" if m.group(2) else "")
    m = re.match(r"^제?(\d+)조?(?:의(\d+))?$", s)
    if m and ("조" in s or "제" in s):
        return "article", m.group(1) + (f"의{m.group(2)}" if m.group(2) else "")
    m = re.match(r"^부칙(\d*)", s)
    if m:
        return "addendum", m.group(1) or ""
    return "other", s


def _law_ordinance_full(mst, timeout=6.0):
    """get_ordinance 전체 응답 → 카드·조문 목차·별표 목록 요약(7일 캐시)."""
    key = f"law_ord_full:{mst}"
    hit = _cache_read(key, LAW_MCP_TTL_SEC)
    if hit is not None:
        return hit
    data = _law_mcp_call("get_ordinance", {"mst": mst}, timeout=timeout)
    card = _law_card_from(data.get("자치법규") or {})
    toc = [
        {"jo": a.get("조") or "", "title": a.get("제목") or ""}
        for a in (data.get("조문") or [])
    ]
    attached = []
    for b in (data.get("별표") or []):
        raw = (b.get("제목") or "").strip()
        no_txt = re.sub(r"\s+", "", b.get("번호") or "")
        if not no_txt:
            mm = re.match(r"^\[\s*(별표\s*\d+(?:의\d+)?)\s*\]", raw)
            if mm:
                no_txt = re.sub(r"\s+", "", mm.group(1))
        title = re.sub(r"^\[\s*별표\s*\d+(?:의\d+)?\s*\]\s*", "", raw).strip()
        attached.append({"no": no_txt, "title": title, "kind": b.get("구분") or ""})
    out = {
        "card": card,
        "toc": toc,
        "attached": attached,
        "source_url": data.get("출처") or _law_url_for_ordinance(mst),
    }
    _cache_write(key, out)
    return out


def _law_ordinance_article(mst, no, timeout=6.0):
    """get_ordinance(mst, no) 조문 원문(7일 캐시)."""
    key = f"law_ord_art:{mst}:{no}"
    hit = _cache_read(key, LAW_MCP_TTL_SEC)
    if hit is not None:
        return hit
    data = _law_mcp_call("get_ordinance", {"mst": mst, "no": no}, timeout=timeout)
    card = _law_card_from(data.get("자치법규") or {})
    not_found = data.get("결과") == "없음"
    arts = [
        {"jo": a.get("조") or "", "title": a.get("제목") or "", "text": a.get("내용") or ""}
        for a in (data.get("조문") or [])
    ]
    out = {
        "found": (not not_found) and bool(arts),
        "article": arts[0] if (arts and not not_found) else None,
        "more": arts[1:] if len(arts) > 1 else [],
        "card": card,
        "note": (data.get("안내") or "") if not_found else "",
        "toc_count": data.get("조문_수"),
        "source_url": data.get("출처") or _law_url_for_ordinance(mst),
    }
    if out["found"] or not_found:
        _cache_write(key, out)
    return out


def _strip_tags(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s or "")
    return re.sub(r"\s+", " ", html_lib.unescape(s)).strip()


def _parse_eum_marks(page: str, mark_id: str):
    m = re.search(r'id="' + mark_id + r'"[^>]*>(.*?)</td>', page, re.S)
    if not m:
        return []
    out = []
    for attrs, text in re.findall(r"<a([^>]*)>([^<]+)</a>", m.group(1)):
        if any(x in attrs for x in ("closeLayer", "layer_close", "fn_lwLawDet")):
            continue
        txt = html_lib.unescape(text).strip()
        if txt and txt != "자세히" and txt not in out:
            out.append(txt)
    return out


def _eum_cell_status(cell: str):
    if "ico_won" in cell:
        return "allowed", ""
    if "ico_semo" in cell:
        return "conditional", "△"
    txt = _strip_tags(cell)
    if txt == "":
        return "allowed", ""
    if txt.upper() == "X":
        return "blocked", "X"
    if txt in ("O", "○", "원", "가능"):
        return "allowed", txt
    if txt in ("△", "▲", "세모", "조건부"):
        return "conditional", txt
    return "conditional", txt[:24]


def fetch_land_act(pnu: str):
    """토지이음 토지이용계획 상세(행위제한)를 조회해 구조화된 JSON으로 반환한다."""
    t0 = time.time()
    sess = requests.Session()
    url1 = f"https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?pnu={pnu}&mode=search&isNoScr=script"
    r = sess.get(url1, headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
    if r.status_code != 200:
        raise RuntimeError(f"eum detail HTTP {r.status_code}")
    page = r.content.decode("euc-kr", "replace")
    ordinances = _parse_eum_ordinances(page)

    vals = {}
    for name in ("sUcodeListExt", "facilityTableUcodeList", "sehUcodeListExt"):
        m = re.search(r"var\s+" + name + r"\s*=\s*[\"']([^\"']*)[\"']", page)
        val = (m.group(1) if m else "").strip()
        vals[name] = "" if val.lower() == "null" else val
    if not vals["sehUcodeListExt"] and not vals["facilityTableUcodeList"]:
        if "코드:-1" in page or "전송이 원활하지 않습니다" in page:
            raise RuntimeError("EUM_TEMP_OUTAGE")
        raise RuntimeError("eum 용도지역 코드 없음")

    remaining = max(2.0, 8.6 - (time.time() - t0))
    r2 = sess.post(
        "https://www.eum.go.kr/web/ar/lu/luLandDetAnal01.jsp",
        data={"pnu": pnu, **vals},
        headers={
            "User-Agent": "Mozilla/5.0",
            "Referer": url1,
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        timeout=remaining,
    )
    if r2.status_code != 200:
        raise RuntimeError(f"eum anal HTTP {r2.status_code}")
    anal = r2.content.decode("euc-kr", "replace")

    zones = []
    m_thead = re.search(r"<thead[^>]*>(.*?)</thead>", anal, re.S)
    if m_thead:
        zones = [
            html_lib.unescape(v).strip()
            for v in re.findall(r'name="act_uname"[^>]*value="([^"]*)"', m_thead.group(1))
        ]
        if not zones:
            zones = [
                _strip_tags(x)
                for x in re.findall(r'<th[^>]*class="[^"]*bg01[^"]*"[^>]*>(.*?)</th>', m_thead.group(1), re.S)
            ]
    zones = [z for z in zones if z]
    if not zones:
        zones = _parse_eum_marks(page, "present_mark1")[:1] or ["용도지역"]

    items = []
    category = ""
    m_tb = re.search(r"<tbody[^>]*>(.*?)</tbody>", anal, re.S)
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", m_tb.group(1), re.S) if m_tb else []
    for row in rows:
        if "<em>" in row and 'class="mb' not in row:
            m_em = re.search(r"<em>\s*[+-]\s*</em>\s*(.*?)\s*</td>", row, re.S)
            if m_em:
                category = _strip_tags(m_em.group(1))
                continue
        tds = re.findall(r"<td([^>]*)>(.*?)</td>", row, re.S)
        if len(tds) < 2:
            continue
        name = _strip_tags(tds[0][1])
        if not name:
            continue
        zone_tds = [c for (_, c) in tds[1:] if "act_pop" not in c][: len(zones)]
        if not zone_tds:
            continue
        parsed = [_eum_cell_status(c) for c in zone_tds]
        sts = [s for s, _ in parsed]
        if all(s == "allowed" for s in sts):
            status = "allowed"
        elif all(s == "blocked" for s in sts):
            status = "blocked"
        else:
            status = "conditional"
        item = {
            "category": category or "기타",
            "name": name,
            "status": status,
            "raw": parsed[0][1],
        }
        if len(zones) > 1:
            item["by_zone"] = {zones[i]: parsed[i][0] for i in range(min(len(zones), len(parsed)))}
        items.append(item)

    counts = {"allowed": 0, "blocked": 0, "conditional": 0}
    for it in items:
        counts[it["status"]] += 1

    # 법제처 OPEN LAW 매칭은 남은 시간 안에서만 시도한다 (느리거나 실패해도 기존 행위제한 표는 그대로 반환)
    meta_pending = _enrich_ordinances_law_mcp(ordinances, budget=9.2 - (time.time() - t0))

    return {
        "ok": True,
        "pnu": pnu,
        "zones": zones,
        "land_use_zones": _parse_eum_marks(page, "present_mark1"),
        "other_laws": _parse_eum_marks(page, "present_mark2"),
        "counts": counts,
        "total": len(items),
        "items": items,
        "ordinances": ordinances,
        "ordinance_meta_pending": bool(meta_pending),
    }


@app.get("/api/land_act")
def land_act():
    pnu = re.sub(r"\D", "", request.args.get("pnu") or "")
    if len(pnu) != 19:
        return jsonify(ok=False, error="PNU(19자리)가 필요합니다."), 400
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT payload, ts FROM land_act_cache WHERE pnu = ?", (pnu,)
        ).fetchone()
        now = time.time()
        if row and (now - (row[1] or 0)) < LAND_ACT_TTL_SEC:
            cached = json.loads(row[0])
            # 조례 추출 이전 버전 캐시는 새로 조회한다
            if "ordinances" in cached:
                return jsonify(cached)
        try:
            data = fetch_land_act(pnu)
        except Exception as exc:
            if row:
                cached = json.loads(row[0])
                cached["stale"] = True
                return jsonify(cached)
            is_outage = "EUM_TEMP_OUTAGE" in str(exc)
            return jsonify(
                ok=False,
                pnu=pnu,
                error_code="EUM_TEMP_OUTAGE" if is_outage else "LAND_ACT_ERROR",
                error=(
                    "토지이음 일시 장애(코드:-1)로 행위제한 상세표를 불러올 수 없어요. 아래 법제처 용도지역 조례 원문으로 확인해 주세요."
                    if is_outage
                    else "토지이음 행위제한을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
                ),
            )
        if not data.get("items"):
            if row:
                return jsonify(json.loads(row[0]))
            return jsonify(
                ok=False,
                pnu=pnu,
                error="토지이음에서 행위제한 정보를 찾지 못했습니다.",
            )
        # 법제처 매칭이 미완료면 15분만 캐시해 다음 조회에서 다시 시도한다
        ttl = LAND_ACT_PARTIAL_TTL_SEC if data.get("ordinance_meta_pending") else LAND_ACT_TTL_SEC
        cache_ts = now - (LAND_ACT_TTL_SEC - ttl)
        conn.execute(
            "INSERT OR REPLACE INTO land_act_cache (pnu, payload, ts) VALUES (?, ?, ?)",
            (pnu, json.dumps(data, ensure_ascii=False), cache_ts),
        )
        conn.commit()
        return jsonify(data)
    finally:
        conn.close()


@app.get("/api/ordinance")
def ordinance_detail():
    """토지이음 근거 조례 조항 → 법제처 OPEN LAW 조례 원문·별표 정보."""
    name = (request.args.get("name") or "").strip()
    mst = re.sub(r"\D", "", request.args.get("mst") or "")
    jo = (request.args.get("jo") or "").strip()
    if not mst:
        if not name:
            return jsonify(ok=False, error="조례명(name) 또는 자치법규일련번호(mst)가 필요합니다."), 400
        try:
            meta = _law_find_ordinance(name, timeout=6.0)
        except Exception:
            return jsonify(ok=False, error="법제처 OPEN LAW에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."), 502
        if not meta.get("found") or not meta.get("mst"):
            return jsonify(ok=False, error=f"법제처 자치법규 검색에서 '{name}' 조례를 찾지 못했습니다."), 404
        mst = meta["mst"]
    kind, no = _parse_jo_label(jo)
    base = {
        "ok": True,
        "mst": mst,
        "jo": jo,
        "law_hint": name,
        "source": "법제처 OPEN LAW MCP (law.go.kr)",
    }
    try:
        if kind == "attached":
            full = _law_ordinance_full(mst, timeout=6.0)
            want = "별표" + no
            target = None
            for b in full.get("attached") or []:
                if re.sub(r"\s+", "", b.get("no") or "") == want:
                    target = b
                    break
            return jsonify(
                **base,
                kind="attached",
                card=full["card"],
                attached=target,
                attached_list=[b.get("no") or b.get("title") or "" for b in (full.get("attached") or [])][:80],
                source_url=full["source_url"],
                note=(
                    "별표 제목은 법제처 조례 본문에서 확인했고, 별표 본문(표)은 법제처 원문 페이지에서 확인하세요."
                    if target else f"법제처 조례 별표 목록에서 {want}을 찾지 못했습니다."
                ),
            )
        if kind == "article":
            art = _law_ordinance_article(mst, no, timeout=6.0)
            return jsonify(
                **base,
                kind="article",
                found=art["found"],
                article=art.get("article"),
                more=art.get("more") or [],
                card=art["card"],
                note=art.get("note") or "",
                source_url=art["source_url"],
            )
        if kind == "addendum":
            return jsonify(
                **base,
                kind="addendum",
                card=None,
                note="부칙은 법제처 원문 페이지에서 확인하세요.",
                source_url=_law_url_for_ordinance(mst),
            )
        full = _law_ordinance_full(mst, timeout=6.0)
        return jsonify(
            **base,
            kind="overview",
            card=full["card"],
            toc=full.get("toc") or [],
            attached=full.get("attached") or [],
            source_url=full["source_url"],
        )
    except Exception:
        return jsonify(ok=False, error="법제처 OPEN LAW에서 조례 본문을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."), 502


@app.get("/api/law_search")
def law_search():
    """조례·법령 키워드 검색 (법제처 OPEN LAW search_ordinances + search_law_name)."""
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify(ok=False, error="검색어(q)가 필요합니다."), 400
    ckey = f"law_search:{q}"
    hit = _cache_read(ckey, 86400)
    if hit is not None:
        return jsonify(hit)

    def _ord():
        try:
            return _law_mcp_call("search_ordinances", {"query": q, "display": 8}, timeout=5.0)
        except Exception:
            return None

    def _law():
        try:
            return _law_mcp_call("search_law_name", {"query": q, "display": 8}, timeout=5.0)
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=2) as ex:
        f_ord, f_law = ex.submit(_ord), ex.submit(_law)
        ord_data, law_data = f_ord.result(), f_law.result()
    if ord_data is None and law_data is None:
        return jsonify(ok=False, error="법제처 OPEN LAW 검색에 연결하지 못했습니다."), 502
    ordinances = []
    for r in (ord_data or {}).get("자치법규") or []:
        mst = str(r.get("자치법규일련번호") or "")
        ordinances.append({
            "mst": mst,
            "name": r.get("자치법규명") or "",
            "region": r.get("지자체") or "",
            "kind": r.get("종류") or "",
            "effective_date": r.get("시행일자") or "",
            "promulgation_date": r.get("공포일자") or "",
            "revision_type": r.get("제개정구분") or "",
            "url": _law_url_for_ordinance(mst),
        })
    # 앞 8건에 정확히 같은 이름이 없으면 정확 일치 후보를 앞에 붙인다
    qnorm = _norm_law_key(q)
    if qnorm and not any(_norm_law_key(o["name"]) == qnorm for o in ordinances):
        try:
            em = _law_find_ordinance(q, timeout=4.0)
        except Exception:
            em = None
        if em and em.get("found"):
            ordinances.insert(0, {
                "mst": em.get("mst") or "",
                "name": em.get("law_name") or "",
                "region": em.get("region") or "",
                "kind": em.get("law_kind") or "",
                "effective_date": em.get("effective_date") or "",
                "promulgation_date": em.get("promulgation_date") or "",
                "revision_type": em.get("revision_type") or "",
                "url": em.get("url") or "",
            })
    laws = []
    for r in (law_data or {}).get("결과") or []:
        nm = r.get("법령명") or ""
        laws.append({
            "mst": str(r.get("MST") or ""),
            "name": nm,
            "law_type": r.get("법령구분") or "",
            "ministry": r.get("소관부처") or "",
            "effective_date": r.get("시행일자") or "",
            "promulgation_date": r.get("공포일자") or "",
            "revision_type": r.get("제개정") or "",
            "short_name": r.get("약칭") or "",
            "url": ("https://www.law.go.kr/법령/" + urllib.parse.quote(nm)) if nm else "",
        })
    out = {
        "ok": True,
        "q": q,
        "source": "법제처 OPEN LAW MCP (law.go.kr)",
        "ordinances": ordinances,
        "laws": laws,
    }
    _cache_write(ckey, out)
    return jsonify(out)


# ---------------------------------------------------------------------------
# 토지이용계획 상세(토지이음 luLandDet.jsp) + 건폐율·용적률 상한(법제처 자치법규)
# + 신축 가능 규모·예상 건축비(참고)
# ---------------------------------------------------------------------------
LAND_PLAN_TTL_SEC = 7 * 86400
PYEONG_M2 = 3.3058
PARKING_RULE_TTL_SEC = 7 * 86400

ZONE_CANON = [
    "제1종전용주거지역", "제2종전용주거지역",
    "제1종일반주거지역", "제2종일반주거지역", "제3종일반주거지역",
    "준주거지역",
    "중심상업지역", "일반상업지역", "근린상업지역", "유통상업지역",
    "전용공업지역", "일반공업지역", "준공업지역",
    "보전녹지지역", "생산녹지지역", "자연녹지지역",
    "보전관리지역", "생산관리지역", "계획관리지역",
    "농림지역", "자연환경보전지역",
]
_ZONE_CANON_SORTED = sorted(ZONE_CANON, key=len, reverse=True)

# 법제처 국가법령정보센터(law.go.kr) 원문으로 확인한 용도지역별 기본 상한
# 「국토의 계획 및 이용에 관한 법률 시행령」(MST 292103, 시행 2026-12-03)
#   · 제84조제1항(용도지역안에서의 건폐율) · 제85조제1항(용도지역 안에서의 용적률) 각 호
#   · 조례는 이 범위 안에서 별도로 정하므로 실제 허용치는 지자체 조례를 확인해야 한다.
ZONE_LAW_LIMITS = {
    "제1종전용주거지역": (50, 100),
    "제2종전용주거지역": (50, 150),
    "제1종일반주거지역": (60, 200),
    "제2종일반주거지역": (60, 250),
    "제3종일반주거지역": (50, 300),
    "준주거지역": (70, 500),
    "중심상업지역": (90, 1500),
    "일반상업지역": (80, 1300),
    "근린상업지역": (70, 900),
    "유통상업지역": (80, 1100),
    "전용공업지역": (70, 300),
    "일반공업지역": (70, 350),
    "준공업지역": (70, 400),
    "보전녹지지역": (20, 80),
    "생산녹지지역": (20, 100),
    "자연녹지지역": (20, 100),
    "보전관리지역": (20, 80),
    "생산관리지역": (20, 80),
    "계획관리지역": (40, 100),
    "농림지역": (20, 80),
    "자연환경보전지역": (20, 80),
}
ZONE_LAW_LIMITS_SOURCE = {
    "law_name": "국토의 계획 및 이용에 관한 법률 시행령",
    "article_bcr": "제84조제1항",
    "article_far": "제85조제1항",
    "effective_date": "20261203",
    "url": "https://www.law.go.kr/법령/국토의계획및이용에관한법률시행령",
    "mst": "292103",
}
ZONE_LAW_FALLBACK_NOTE = "※ 토지이음 장애로 법령 기준 참고 상한 표시 (지자체 조례 별도 확인)"

# 평당 건축비 참고치 — 2025~2026 공개 자료에서 확인한 값만 적는다(임의 추정값 금지).
BUILD_COST_REF = {
    "as_of": "2025년도 기준(한국부동산원)·2026년 6월 시장 참고범위",
    "unit": "만원/평",
    "low": 600,
    "high": 750,
    "official": {
        "label": "한국부동산원 「2025년도 건물신축단가표 용도별 평균값」 근린생활시설",
        "won_per_m2": 1920997,
        "man_per_pyeong": 635,
        "note": "용도별 (건물표준단가+부대설비단가) 평균, 시스템 에어컨 제외, 2025년도 값 시달 이후 착공신고분부터 적용",
    },
    "sources": [
        {"name": "한국부동산원 「2025년도 건물신축단가표 용도별 평균값」 공지 (인천광역시건축사회, 2026-01-07)", "url": "https://www.inkira.or.kr/bbs/board.php?bo_table=notice&mid=20&wr_id=2481"},
        {"name": "에이코드건축사사무소 「근린생활시설 건축비 얼마나 들까」(2026-06-05) — RC조 소규모 상가 직접공사비 600~750만원/평", "url": "https://www.acode-architects.com/news/geunrin-construction-cost/"},
        {"name": "에이코드건축사사무소 「2026년 용도별 평균 건축비」(2026-06-06) — 근린생활시설 1,920,997원/㎡ ≈ 635만원/평", "url": "https://www.acode-architects.com/news/yongdobyeol-pyeongdan-geonchukbi-2026/"},
    ],
    "note": "설계·감리·인허가·철거·지하층 공사·부가세·토목·기반시설 비용 별도. 현장 여건과 마감 수준에 따라 크게 달라지는 참고치입니다.",
}


def _canonical_zone(*texts):
    """문자열들에서 표준 용도지역명(예: '제3종일반주거지역')을 찾는다."""
    for t in texts:
        s = re.sub(r"\s+", "", t or "")
        if not s:
            continue
        for z in _ZONE_CANON_SORTED:
            if z in s:
                return z
    return None


def _loc_tokens(loc):
    toks = [t for t in re.split(r"\s+", (loc or "").strip()) if t]
    out = {"sido": "", "sigungu": "", "gu": ""}
    if toks and (toks[0].endswith("특별시") or toks[0].endswith("광역시") or toks[0].endswith("특별자치시") or toks[0].endswith("도")):
        out["sido"] = toks[0]
        rest = toks[1:]
    else:
        rest = toks
    for t in rest:
        if t.endswith("구") and not out["gu"]:
            out["gu"] = t
        elif (t.endswith("시") or t.endswith("군")) and not out["sigungu"]:
            out["sigungu"] = t
    return out


def _kor_num(s):
    """'1천300'·'1,300'·'800' → 정수. 못 읽으면 None."""
    t = re.sub(r"[\s,]", "", s or "")
    if not t:
        return None
    total = 0
    for unit, val in (("천", 1000), ("백", 100)):
        if unit in t:
            a, _, t = t.partition(unit)
            if a.isdigit():
                total += int(a) * val
    if t.isdigit():
        total += int(t)
    return total or None


def _parse_zone_limit_items(text):
    """조례 조문(제1항 ①)의 'N. 용도지역 : N퍼센트 이하' 목록을 {용도지역: {pct, text, note}}로 파싱한다."""
    s = re.sub(r"<[^>]*>", "", re.sub(r"\s+", " ", text or "")).strip()
    i1 = s.find("①")
    if i1 != -1:
        s0 = s[i1 + 1:]
    else:
        m = re.match(r"^제\d+조\([^)]*\)\s*", s)
        s0 = s[m.end():] if m else s
    i2 = s0.find("②")
    para = s0[:i2] if i2 != -1 else s0
    it_re = re.compile(r"(?<![\d.])(\d{1,2})\.\s*([^:：]{1,44}?)\s*[:：]\s*([0-9][0-9,천백]*)\s*(?:퍼센트|%)")
    ms = list(it_re.finditer(para))
    items = {}
    for idx, m in enumerate(ms):
        zone_raw = re.sub(r"\(.*$", "", m.group(2)).strip()
        zone = _canonical_zone(zone_raw) or re.sub(r"\s+", "", zone_raw)
        pct = _kor_num(m.group(3))
        if not zone or pct is None:
            continue
        end = ms[idx + 1].start() if idx + 1 < len(ms) else len(para)
        raw = re.sub(r"\s+", " ", para[m.start():end]).strip()
        tail = raw[m.end() - m.start():]
        note = ""
        mn = re.search(r"\(([^()]{1,80})\)", tail)
        if mn:
            note = mn.group(1).strip()
        if zone not in items:
            items[zone] = {"pct": pct, "text": raw[:170], "note": note[:140]}
    return items


def _find_zone_limit_article(articles, key):
    """'건폐율'/'용적률' + '용도지역' 조문을 고른다(제목 일치 우선)."""
    other = "용적률" if key == "건폐율" else "건폐율"
    best = None
    for a in articles:
        title = a.get("title") or ""
        text = a.get("text") or ""
        head = text[:80]
        if key not in title and key not in head:
            continue
        if other in title:
            continue
        if "용도지역" not in title and "용도지역" not in head:
            continue
        score = 0
        if "용도지역" in title and key in title:
            score += 10
        elif key in title:
            score += 6
        elif "용도지역" in head:
            score += 3
        if "안에서의" in title or "에서의" in title:
            score += 2
        items = _parse_zone_limit_items(text)
        if not items:
            continue
        cand = {"score": score, "article": a, "items": items}
        if best is None or cand["score"] > best["score"]:
            best = cand
    return best


def _law_zone_limits(mst, timeout=7.0):
    """법제처 자치법규(도시계획 조례) 전체 조문 → 용도지역별 건폐율·용적률 상한표(7일 캐시)."""
    mst = re.sub(r"\D", "", str(mst or ""))
    if not mst:
        return None
    ckey = f"law_zone_limits:{mst}"
    hit = _cache_read(ckey, LAW_MCP_TTL_SEC)
    if hit is not None:
        return hit
    data = _law_mcp_call("get_ordinance", {"mst": mst}, timeout=timeout)
    card = _law_card_from(data.get("자치법규") or {})
    arts = [
        {"jo": a.get("조") or "", "title": a.get("제목") or "", "text": a.get("내용") or ""}
        for a in (data.get("조문") or [])
    ]
    out = {
        "mst": mst,
        "card": card,
        "source_url": data.get("출처") or _law_url_for_ordinance(mst),
        "bcr": None,
        "far": None,
    }
    for kind, key in (("bcr", "건폐율"), ("far", "용적률")):
        found = _find_zone_limit_article(arts, key)
        if not found:
            continue
        art = found["article"]
        out[kind] = {
            "article": art.get("jo") or "",
            "title": art.get("title") or "",
            "items": found["items"],
            "lead": re.sub(r"\s+", " ", re.sub(r"<[^>]*>", "", art.get("text") or ""))[:1100],
        }
    _cache_write(ckey, out)
    return out


def _parse_parking_attach(form):
    """주차장법 시행령 별표1 본문 표 → {근린생활시설, 업무시설, 기타} 설치기준."""
    body = ""
    for b in form.get("별표") or []:
        if "부설주차장" in (b.get("제목") or "") and "설치" in (b.get("제목") or ""):
            body = b.get("본문") or ""
            break
    if not body:
        return None
    rows = []
    cur = None
    for line in body.splitlines():
        ln = line.strip()
        if ln.startswith("비고") or ln.startswith("┗"):
            break
        if "│" not in ln:
            continue
        left, _, right = ln.partition("│")
        left = left.strip("┃│ ").strip()
        right = right.strip("┃│ ").strip()
        mnew = re.match(r"^┃\s*(\d{1,2})\.\s*", ln)
        if mnew:
            cur = {"no": int(mnew.group(1)), "label": left, "criteria": right}
            rows.append(cur)
        elif cur is not None:
            cur["label"] += left
            cur["criteria"] += right
    out_rows = {}
    for r in rows:
        lab = re.sub(r"\s+", "", r["label"])
        crit = re.sub(r"\s+", "", r["criteria"])
        md = re.search(r"시설면적([\d,]+)㎡당1대", crit) or re.search(r"시설면적/([\d,]+)㎡", crit)
        if not md:
            continue
        div = _kor_num(md.group(1))
        if not div:
            continue
        rec = {"label": "", "raw_label": re.sub(r"\s+", " ", r["label"]).strip(), "divisor_m2": div, "text": f"시설면적 {div}㎡당 1대", "raw_criteria": crit[:180], "row_no": r["no"]}
        if "근린생활시설" in lab and "근린생활시설" not in out_rows:
            rec["label"] = "제1종·제2종 근린생활시설"
            out_rows["근린생활시설"] = rec
        elif "업무시설" in lab and "업무시설" not in out_rows:
            rec["label"] = "업무시설"
            out_rows["업무시설"] = rec
        elif "그밖의" in lab and "기타" not in out_rows:
            rec["label"] = "그 밖의 건축물"
            out_rows["기타"] = rec
    return out_rows or None


def _parking_rule(timeout=6.0):
    """주차장법 시행령 별표1(부설주차장 설치기준)을 법제처에서 받아 파싱(7일 캐시)."""
    ckey = "parking_rule:v2"
    hit = _cache_read(ckey, PARKING_RULE_TTL_SEC)
    if hit is not None:
        return hit
    d = _law_mcp_call("search_law_name", {"query": "주차장법 시행령", "display": 10}, timeout=timeout)
    pick = None
    for r in d.get("결과") or []:
        if _norm_law_key(r.get("법령명")) == _norm_law_key("주차장법 시행령"):
            pick = r
            break
    if not pick:
        return None
    mst = str(pick.get("MST") or "")
    ef = str(pick.get("시행일자") or "")
    form = _law_mcp_call("get_attached_form", {"law_name": "주차장법 시행령", "mst": mst, "ef_yd": ef, "no": "1"}, timeout=timeout)
    rows = _parse_parking_attach(form)
    if not rows:
        return None
    out = {
        "law_name": "주차장법 시행령",
        "article": "제6조·별표1",
        "mst": mst,
        "effective_date": form.get("시행일자") or ef,
        "url": form.get("출처") or "https://www.law.go.kr/법령/주차장법%20시행령",
        "rows": rows,
        "rounding": "소수점 이하 0.5 이상은 1대로 올림, 총 주차대수가 1대 미만이면 0대(별표1 비고 제6호)",
        "facility_area_note": "시설면적은 공용면적을 포함한 바닥면적의 합계(별표1 비고 제2호)",
        "local_note": "주차장법 시행령 제6조제1항 단서·제2항에 따라 특별시·광역시·시·군(자치구) 조례로 별표1 설치기준의 2분의 1 범위에서 강화·완화하거나 구역별로 다르게 정할 수 있습니다.",
        "source": "법제처 OPEN LAW MCP (law.go.kr)",
    }
    _cache_write(ckey, out)
    return out


def _local_parking_ordinances(loc, budget=2.2):
    """해당 지자체의 '주차장 설치 및 관리 조례'를 법제처에서 찾아 원문 링크를 붙인다(별표 본문은 API 미제공)."""
    toks = _loc_tokens(loc)
    cands = []
    if toks.get("gu"):
        cands.append(f"{toks.get('sido', '')} {toks['gu']} 주차장 설치 및 관리 조례".strip())
    if toks.get("sigungu"):
        cands.append(f"{toks['sigungu']} 주차장 설치 및 관리 조례")
    if toks.get("sido"):
        cands.append(f"{toks['sido']} 주차장 설치 및 관리 조례")
    cands = list(dict.fromkeys(cands))
    if not cands:
        return []
    k = "park_ord:" + "|".join(cands)
    hit = _cache_read(k, 7 * 86400)
    if hit is not None:
        return hit
    out = []
    t0 = time.time()
    for nm in cands[:3]:
        if time.time() - t0 > budget:
            break
        try:
            m = _law_find_ordinance(nm, timeout=4.0)
        except Exception:
            continue
        if m.get("found") and m.get("match") == "exact":
            out.append({
                "law_name": m.get("law_name") or nm,
                "mst": m.get("mst"),
                "effective_date": m.get("effective_date"),
                "revision_type": m.get("revision_type"),
                "region": m.get("region"),
                "url": m.get("url"),
            })
    if out:
        _cache_write(k, out)
    return out


def _plan_ord_meta(m):
    m = m or {}
    return {
        "law_name": m.get("law_name") or "",
        "mst": m.get("mst") or "",
        "region": m.get("region") or "",
        "effective_date": m.get("effective_date") or "",
        "promulgation_date": m.get("promulgation_date") or "",
        "revision_type": m.get("revision_type") or "",
        "url": m.get("url") or _law_url_for_ordinance(m.get("mst") or ""),
    }


def fetch_eum_plan_meta(pnu):
    """토지이음 luLandDet.jsp 1회 조회로 지역·지구등/추가기재사항/근거 조례를 뽑고,
    법제처 자치법규(도시계획 조례)에서 용도지역별 건폐율·용적률 상한을 매칭한다.
    반환: (meta, pending). pending=True 면 법제처 통신 실패 등으로 일부가 비어 장기 캐시하지 않는다."""
    params = {
        "mode": "search", "selSido": pnu[:2], "selSgg": pnu[2:5], "selUmd": pnu[5:8], "selRi": pnu[8:10],
        "landGbn": pnu[10], "bobn": pnu[11:15], "bubn": pnu[15:19], "pnu": pnu, "isNoScr": "script",
    }
    r = requests.get(
        "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp", params=params,
        headers={"User-Agent": "Mozilla/5.0"}, timeout=6,
    )
    if r.status_code != 200:
        raise RuntimeError(f"eum detail HTTP {r.status_code}")
    page = r.content.decode("euc-kr", "replace")
    txt = re.sub(r"<script.*?</script>|<style.*?</style>", " ", page, flags=re.S)
    txt = re.sub(r"&nbsp;", " ", txt)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\s+", " ", txt)
    m_loc = re.search(r"소재지\s+([가-힣0-9\s\-]+?)\s+지목", txt)
    m_jimok = re.search(r"지목\s+([가-힣]+)\s+\?", txt)
    m_area = re.search(r"면적\s+([\d,\.]+)\s*㎡", txt)
    marks1 = _parse_eum_marks(page, "present_mark1")
    marks2 = _parse_eum_marks(page, "present_mark2")
    marks3 = _parse_eum_marks(page, "present_mark3")
    ords = _parse_eum_ordinances(page)
    loc = m_loc.group(1).strip() if m_loc else ""
    jimok_val = m_jimok.group(1).strip() if m_jimok else None
    area_val = float(m_area.group(1).replace(",", "")) if m_area else None
    zone = _canonical_zone(*marks1)
    pending = False
    if not marks1 or not zone or not area_val or not loc:
        fb = _fintate_land_fallback(pnu)
        if not marks1 and fb.get("land_use_zones"):
            marks1 = fb["land_use_zones"]
            pending = True
        if not marks2 and fb.get("other_laws"):
            marks2 = fb["other_laws"]
            pending = True
        if not loc and fb.get("loc"):
            loc = fb["loc"]
        if not jimok_val and fb.get("jimok"):
            jimok_val = fb["jimok"]
        if not area_val and fb.get("area"):
            area_val = fb["area"]
        if not zone:
            zone = fb.get("zone") or _canonical_zone(*marks1)
    eum_url = (
        f"https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?mode=search&selSido={pnu[:2]}&selSgg={pnu[2:5]}"
        f"&selUmd={pnu[5:8]}&selRi={pnu[8:10]}&landGbn={pnu[10]}&bobn={pnu[11:15]}&bubn={pnu[15:19]}&pnu={pnu}"
    )
    cand_names = [
        o["law_name"] for o in ords
        if "도시계획" in (o.get("law_name") or "") and "조례" in (o.get("law_name") or "") and "시행규칙" not in (o.get("law_name") or "")
    ]
    toks = _loc_tokens(loc)
    for t in (toks.get("gu"), toks.get("sigungu"), toks.get("sido")):
        if t:
            cand_names.append(f"{t} 도시계획 조례")
    cand_names = list(dict.fromkeys([n for n in cand_names if n]))
    ord_meta = None
    for nm in cand_names[:4]:
        try:
            m = _law_find_ordinance(nm, timeout=4.5)
        except Exception:
            pending = True
            continue
        if m.get("found") and m.get("match") == "exact":
            ord_meta = m
            break
    meta = {
        "pnu": pnu,
        "loc": loc or None,
        "jimok": jimok_val,
        "area": area_val,
        "eum_url": eum_url,
        "land_use_zones": marks1,
        "other_laws": marks2,
        "ez_items": marks3,
        "ordinances": [
            {"law_name": o["law_name"], "articles": [a.get("label") for a in (o.get("articles") or [])]}
            for o in ords
        ],
        "zone": zone,
        "ordinance": _plan_ord_meta(ord_meta) if ord_meta else None,
        "limits": None,
        "limits_status": "pending",
        "limits_message": "",
    }
    if not ord_meta:
        if pending:
            meta["limits_message"] = "법제처 조례 조회가 지연되고 있습니다. 잠시 후 다시 시도해 주세요."
            return meta, True
        meta["limits_status"] = "ordinance_not_found"
        meta["limits_message"] = "법제처 자치법규 검색에서 이 지역의 도시계획 조례를 찾지 못했습니다. 조례 원문에서 건폐율·용적률을 확인하세요."
        return meta, False
    if not zone:
        meta["limits_status"] = "zone_unknown"
        meta["limits_message"] = "토지이음에서 용도지역을 읽지 못해 조례의 용도지역별 건폐율·용적률을 매칭하지 못했습니다."
        return meta, False
    try:
        tables = _law_zone_limits(ord_meta.get("mst"), timeout=6.5)
    except Exception:
        meta["limits_status"] = "pending"
        meta["limits_message"] = "법제처에서 조례 본문을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
        return meta, True
    if not tables:
        meta["limits_status"] = "pending"
        return meta, True
    bcr_t = tables.get("bcr") or {}
    far_t = tables.get("far") or {}
    bcr_it = (bcr_t.get("items") or {}).get(zone)
    far_it = (far_t.get("items") or {}).get(zone)
    limits = {"zone": zone, "bcr": None, "far": None, "ordinance": meta["ordinance"]}
    if bcr_it:
        limits["bcr"] = {
            "pct": bcr_it["pct"], "text": bcr_it.get("text"), "note": bcr_it.get("note"),
            "article": bcr_t.get("article"), "title": bcr_t.get("title"), "lead": bcr_t.get("lead"),
        }
    if far_it:
        limits["far"] = {
            "pct": far_it["pct"], "text": far_it.get("text"), "note": far_it.get("note"),
            "article": far_t.get("article"), "title": far_t.get("title"), "lead": far_t.get("lead"),
        }
    limits["note"] = (
        "용도지구·지구단위계획·가로구역별 최고높이·일조권 사선제한 등 개별 규제에 따라 실제 허용치는 달라질 수 있습니다. "
        "법제처 OPEN LAW 조례 원문 기준입니다."
    )
    meta["limits"] = limits
    if limits["bcr"] and limits["far"]:
        meta["limits_status"] = "ok"
    elif limits["bcr"] or limits["far"]:
        meta["limits_status"] = "partial"
        meta["limits_message"] = f"'{zone}'의 건폐율·용적률 중 일부를 조례 조문에서 찾지 못했습니다. 조례 원문을 확인하세요."
    else:
        meta["limits_status"] = "unmatched"
        meta["limits_message"] = f"'{zone}'에 해당하는 용도지역별 건폐율·용적률을 조례 조문에서 찾지 못했습니다. 조례 원문을 확인하세요."
    return meta, False


def _compute_buildable(area, bcr_pct, far_pct, marks=None, deadline=None):
    """대지면적 × 조례 상한(건폐율·용적률)으로 신축 가능 규모·주차대수·예상 건축비를 계산한다(단순 산술 참고치)."""
    footprint = area * bcr_pct / 100.0
    gfa = area * far_pct / 100.0
    ratio = (far_pct / bcr_pct) if bcr_pct else None
    max_height = None
    for it in marks or []:
        mh = re.search(r"최고높이\s*([\d.]+)\s*m", it or "")
        if mh:
            max_height = {"meters": float(mh.group(1)), "text": it}
            break
    gfa_py = gfa / PYEONG_M2
    out = {
        "land_area_m2": round(area, 1),
        "land_area_pyeong": round(area / PYEONG_M2, 1),
        "bcr_pct": bcr_pct,
        "far_pct": far_pct,
        "max_footprint_m2": round(footprint, 1),
        "max_footprint_pyeong": round(footprint / PYEONG_M2, 1),
        "max_gfa_m2": round(gfa, 1),
        "max_gfa_pyeong": round(gfa_py, 1),
        "floor_ratio": round(ratio, 2) if ratio else None,
        "est_floor_down": int(math.floor(ratio)) if ratio else None,
        "est_floor_round": int(round(ratio)) if ratio else None,
        "max_height": max_height,
        "floor_caveat": "용적률 ÷ 건폐율 단순 산술치 — 일조권 사선제한·가로구역별 최고높이·접도 조건·지구단위계획·주차장 확보 여부는 반영하지 않았습니다.",
    }
    pr = None
    try:
        pr = _parking_rule()
    except Exception:
        pr = None
    if pr:
        by_use = {}
        for key, row in (pr.get("rows") or {}).items():
            raw = gfa / row["divisor_m2"]
            cnt = 0 if raw < 1 else int(math.floor(raw + 0.5))
            by_use[key] = {
                "label": row.get("label"), "divisor_m2": row["divisor_m2"], "text": row.get("text"),
                "raw": round(raw, 2), "count": cnt,
            }
        out["parking"] = {"rule": pr, "by_use": by_use, "gfa_m2": round(gfa, 1), "local_ordinances": []}
    cr = BUILD_COST_REF
    out["build_cost"] = {
        "unit": cr["unit"],
        "low": cr["low"],
        "high": cr["high"],
        "total_low_man": int(round(gfa_py * cr["low"])),
        "total_high_man": int(round(gfa_py * cr["high"])),
        "gfa_pyeong": round(gfa_py, 1),
        "official": cr["official"],
        "sources": cr["sources"],
        "as_of": cr["as_of"],
        "note": cr["note"],
    }
    return out


def compose_land_plan(meta, zone_hint="", area_hint=None, deadline=None, lat=None, lng=None):
    out = dict(meta or {})
    out["ok"] = True
    out["source"] = "토지이음(eum.go.kr) · 법제처 OPEN LAW MCP(law.go.kr)"
    limits = dict(out.get("limits") or {})
    area = area_hint or out.get("area")
    # ── 토지이음 장애·조례 미매칭 폴백: land.zone만 있어도 국토계획법 시행령 기본 상한으로 채운다 ──
    zone = _canonical_zone(out.get("zone") or "", zone_hint or "") or (out.get("zone") or zone_hint or "").strip()
    has_both = bool(limits.get("bcr") and limits.get("far"))
    if (not has_both) and zone in ZONE_LAW_LIMITS and not limits.get("fallback"):
        bcr_pct, far_pct = ZONE_LAW_LIMITS[zone]
        if not limits:
            limits = {"zone": zone, "bcr": None, "far": None, "ordinance": out.get("ordinance")}
        limits["zone"] = limits.get("zone") or zone
        if not limits.get("bcr"):
            limits["bcr"] = {
                "pct": bcr_pct, "text": f"{zone}: {bcr_pct}% 이하",
                "note": None, "article": ZONE_LAW_LIMITS_SOURCE["article_bcr"],
                "title": "용도지역안에서의 건폐율", "lead": None, "fallback": True,
            }
        if not limits.get("far"):
            limits["far"] = {
                "pct": far_pct, "text": f"{zone}: {far_pct}% 이하",
                "note": None, "article": ZONE_LAW_LIMITS_SOURCE["article_far"],
                "title": "용도지역 안에서의 용적률", "lead": None, "fallback": True,
            }
        limits["fallback"] = True
        limits["fallback_note"] = ZONE_LAW_FALLBACK_NOTE
        limits["law"] = dict(ZONE_LAW_LIMITS_SOURCE)
        limits["note"] = (
            "국토의 계획 및 이용에 관한 법률 시행령 제84조·제85조의 용도지역별 최대한도(기본 상한)입니다. "
            "지방자치단체 도시계획 조례는 이 범위 안에서 별도로 정하므로, 실제 허용치는 해당 조례를 확인해야 합니다."
        )
        out["limits"] = limits
        out["limits_status"] = "law_fallback"
        out["limits_message"] = ZONE_LAW_FALLBACK_NOTE
    else:
        out["limits"] = limits
    buildable = None
    if limits.get("bcr") and limits.get("far") and area and area > 0:
        buildable = _compute_buildable(
            area, limits["bcr"]["pct"], limits["far"]["pct"], marks=out.get("other_laws") or [], deadline=deadline,
        )
        if deadline is None or time.time() < deadline - 1.2:
            try:
                locs = _local_parking_ordinances(out.get("loc") or "")
            except Exception:
                locs = []
            if locs and buildable.get("parking") is not None:
                buildable["parking"]["local_ordinances"] = locs
        try:
            buildable["rent_yield"] = compute_land_rent_yield(zone, lat, lng, buildable)
        except Exception:
            buildable["rent_yield"] = None
        # 사업성 분석 창: 🏠 단독(통건물) / 🏢 공동(구분) 예상 매매·분양·임대 (참고)
        try:
            buildable["business"] = compute_feasibility_business(zone, lat, lng, buildable)
        except Exception:
            buildable["business"] = None
    out["buildable"] = buildable
    return out


def compute_land_rent_yield(zone, lat, lng, buildable):
    """신축 최대 연면적 기준 주변 상가/주거 임대수익·수익률 추정(참고).

    · 주거지역(주거·준주거): 국토부 전·월세 실거래(핀테이트 RENT dots)의 월세 중앙값(만원/평)
    · 상업지역 등: 직방 인근 상가 임대 호가의 월세 중앙값(만원/평)
    · 수익률 = 연 임대수익 ÷ 예상 건축비(범위 중간값) — 토지비·공실·관리비·대출이자·세금 미반영
    """
    try:
        gfa_py = float((buildable or {}).get("max_gfa_pyeong") or 0)
    except Exception:
        gfa_py = 0.0
    if gfa_py <= 0:
        return None
    bc = (buildable or {}).get("build_cost") or {}
    cost_mid = int(round(((bc.get("total_low_man") or 0) + (bc.get("total_high_man") or 0)) / 2.0))
    z = str(zone or "")
    is_res = ("주거" in z)
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        lat = lng = None
    if lat is None or lng is None or not (lat and lng):
        return None
    unit_rent_man_py = None
    unit_dep_man_py = None
    n = 0
    basis = ""
    market = ""
    if is_res:
        market = "주거(전월세 실거래)"
        for rad in (500, 1000, 1500):
            dots = _fintate_rent_dots(lat, lng, "연립·다세대", rad) or []
            rents, deps = [], []
            for x in dots:
                d = _haversine_m(lat, lng, x["lat"], x["lon"])
                if d > rad:
                    continue
                if x["monthlyRent"] > 0 and x["area"] > 0:
                    rents.append(x["monthlyRent"] / x["area"] * PY_SQM / 10000.0)
                    deps.append(x["deposit"] / x["area"] * PY_SQM / 10000.0)
            n = len(rents)
            if n >= 5 or rad == 1500:
                if rents:
                    unit_rent_man_py = round(_pct(sorted(rents), 0.5), 1)
                    unit_dep_man_py = round(_pct(sorted(deps), 0.5), 1)
                    basis = f"국토부 전·월세 실거래(핀테이트) 반경 {rad}m · 월세 {n}건"
                break
    else:
        market = "상가(직방 임대 호가)"
        raw = _zigbang_store_listings(lat, lng, 700) or []
        rentals = [it for it in _dedupe_rental_items(raw) if _is_rental_store_item(it)]
        rents, deps = [], []
        for it in rentals:
            area = float(it.get("size_m2") or 0)
            py = area / PY_SQM
            if py <= 0:
                continue
            if float(it.get("월세금액") or 0) > 0 or float(it.get("보증금액") or 0) > 0:
                rents.append(float(it.get("월세금액") or 0) / py)
                deps.append(float(it.get("보증금액") or 0) / py)
        n = len(rents)
        if rents:
            unit_rent_man_py = round(_pct(sorted(rents), 0.5), 1)
            unit_dep_man_py = round(_pct(sorted(deps), 0.5), 1)
            basis = f"직방 인근 상가 임대 호가 반경 700m · {n}건"
    if n <= 0 or unit_rent_man_py is None:
        return {
            "available": False, "market": market,
            "note": "주변 임대 표본이 부족해 임대수익을 추정하지 않았습니다.",
        }
    monthly_man = int(round(gfa_py * unit_rent_man_py))
    annual_man = monthly_man * 12
    out = {
        "available": True,
        "market": market,
        "basis": basis,
        "sampleN": n,
        "unit_rent_man_py": unit_rent_man_py,
        "unit_deposit_man_py": unit_dep_man_py,
        "gfa_pyeong": round(gfa_py, 1),
        "est_monthly_man": monthly_man,
        "est_annual_man": annual_man,
        "cost_mid_man": cost_mid,
        "yield_pct": (round(annual_man * 100.0 / cost_mid, 2) if cost_mid > 0 else None),
        "note": (
            "신축 최대 연면적 × 주변 월세 중앙값으로 계산한 참고치입니다. "
            "수익률은 예상 건축비(범위 중간값) 대비 단순 임대수익률이며 토지비·공실·관리비·대출이자·세금은 반영하지 않았습니다."
        ),
    }
    return out


@app.get("/api/land_plan_detail")
def land_plan_detail():
    """토지 탭 「토지이용계획」 상세: 지역·지구등 전체 + 조례 건폐율·용적률 상한 + 신축 가능 규모·예상 건축비."""
    t0 = time.time()
    pnu = re.sub(r"\D", "", request.args.get("pnu") or "")
    if len(pnu) != 19:
        return jsonify(ok=False, error="PNU(19자리)가 필요합니다."), 400
    zone_hint = (request.args.get("zone") or "").strip()
    area_hint = None
    try:
        v = float(request.args.get("area") or 0)
        if v > 0:
            area_hint = v
    except Exception:
        pass
    try:
        lat_q = float(request.args.get("lat") or 0) or None
        lng_q = float(request.args.get("lng") or 0) or None
    except Exception:
        lat_q = lng_q = None
    ckey = f"eum_plan:{pnu}"
    meta = _cache_read(ckey, LAND_PLAN_TTL_SEC)
    if meta is None:
        try:
            meta, pending = fetch_eum_plan_meta(pnu)
        except Exception:
            meta = None
            ecfg = {
                "pnu": pnu, "loc": None, "jimok": None, "area": area_hint,
                "eum_url": (
                    f"https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?mode=search&selSido={pnu[:2]}&selSgg={pnu[2:5]}"
                    f"&selUmd={pnu[5:8]}&selRi={pnu[8:10]}&landGbn={pnu[10]}&bobn={pnu[11:15]}&bubn={pnu[15:19]}&pnu={pnu}"
                ),
                "land_use_zones": [zone_hint] if zone_hint else [],
                "other_laws": [], "ez_items": [], "ordinances": [],
                "zone": _canonical_zone(zone_hint) or (zone_hint or None),
                "ordinance": None, "limits": None, "limits_status": "pending", "limits_message": "",
            }
            # 토지이음·법제처 조회가 완전히 실패해도, 용도지역(zone)·면적 힌트가 있으면
            # 국토계획법 시행령 기준 상한 폴백으로 사업성 분석을 채운다.
            if (zone_hint or area_hint) and (ecfg["zone"] in ZONE_LAW_LIMITS or area_hint):
                meta = ecfg
            else:
                return jsonify(ok=False, pnu=pnu, error="토지이음 토지이용계획을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."), 502
        if meta and not pending:
            _cache_write(ckey, meta)
    if not meta:
        return jsonify(ok=False, pnu=pnu, error="토지이음 토지이용계획 정보가 없습니다."), 404
    try:
        data = compose_land_plan(meta, zone_hint, area_hint, deadline=t0 + 8.6, lat=lat_q, lng=lng_q)
    except Exception:
        data = dict(meta)
        data["ok"] = True
        data["buildable"] = None
    return jsonify(data)


# ---------------------------------------------------------------------------
# 필지 경계 폴리곤 (VWorld 연속지적도 LP_PA_CBND_BUBUN)
# ---------------------------------------------------------------------------
PARCEL_POLY_TTL_SEC = 30 * 24 * 3600  # 30일


def _geojson_ring_to_latlng(ring):
    """GeoJSON 링([[lng, lat], ...]) → 화면용 [[lat, lng], ...]."""
    out = []
    if not isinstance(ring, list):
        return out
    for pt in ring:
        if not isinstance(pt, (list, tuple)) or len(pt) < 2:
            continue
        try:
            lng = float(pt[0])
            lat = float(pt[1])
        except Exception:
            continue
        if not (math.isfinite(lat) and math.isfinite(lng)):
            continue
        out.append([round(lat, 7), round(lng, 7)])
    # 닫힌 링이면 끝점(첫 점과 같은 점)을 뺀다 — Kakao Polygon 이 알아서 닫는다.
    if len(out) >= 4 and out[0] == out[-1]:
        out = out[:-1]
    return out


def _geojson_polygons_to_latlng(geometry):
    """GeoJSON Polygon/MultiPolygon → [[외곽선, 구멍선...], ...] (각 선은 [[lat, lng], ...])."""
    polys = []
    if not isinstance(geometry, dict):
        return polys
    gtype = geometry.get("type")
    coords = geometry.get("coordinates")
    if not isinstance(coords, list):
        return polys
    if gtype == "Polygon":
        raw_polys = [coords]
    elif gtype == "MultiPolygon":
        raw_polys = [p for p in coords if isinstance(p, list)]
    else:
        return polys
    for raw in raw_polys:
        rings = []
        for ring in raw:
            ll = _geojson_ring_to_latlng(ring)
            if len(ll) >= 3:
                rings.append(ll)
        if rings:
            polys.append(rings)
    return polys


@app.get("/api/parcel_polygon")
def parcel_polygon():
    """PNU(19자리) → VWorld 연속지적도 필지 경계.
    키는 요청마다 환경변수 VWORLD_API_KEY 에서 읽는다(하드코딩 금지).
    polygons: [ [외곽선 [[lat,lng],...], 구멍선 ...], ... ] — GeoJSON [lng,lat] 을 [lat,lng] 로 바꿔 내려준다."""
    pnu = (request.args.get("pnu") or "").strip()
    if not re.fullmatch(r"\d{19}", pnu):
        return jsonify(ok=False, reason="bad_pnu", error="PNU(19자리 숫자)가 필요합니다.", polygons=[]), 400
    key = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if not key:
        resp = jsonify(ok=False, reason="no_key", pnu=pnu, polygons=[])
        resp.headers["Cache-Control"] = "no-store"
        return resp
    ckey = f"vworld_poly:{pnu}"
    hit = _cache_read(ckey, PARCEL_POLY_TTL_SEC)
    if isinstance(hit, dict) and hit.get("ok"):
        return jsonify(hit)
    domain = (os.environ.get("VWORLD_DOMAIN") or (request.host_url or "").rstrip("/") or "https://port-0-bibi-map-web-my178dkee9a4d1e2.sel3.cloudtype.app").strip()
    if domain.startswith("http://") and ".cloudtype.app" in domain:
        domain = "https://" + domain[len("http://"):]
    d = {}
    try:
        r = requests.get(
            "https://api.vworld.kr/req/data",
            params={
                "service": "data",
                "request": "GetFeature",
                "data": "LP_PA_CBND_BUBUN",
                "key": key,
                "domain": domain,
                "attrFilter": f"pnu:=:{pnu}",
                "crs": "EPSG:4326",
                "format": "json",
                "geometry": "true",
                "attribute": "true",
                "size": "10",
            },
            headers={"Referer": domain + "/", "User-Agent": "Mozilla/5.0"},
            timeout=8,
        )
        if r.status_code == 200:
            d = r.json()
    except Exception:
        d = {}
    resp_obj = d.get("response") if isinstance(d, dict) else None
    status = (resp_obj or {}).get("status") if isinstance(resp_obj, dict) else ""
    features = []
    if status == "OK":
        try:
            features = (((resp_obj.get("result") or {}).get("featureCollection") or {}).get("features")) or []
        except Exception:
            features = []
    polygons = []
    jibun = ""
    addr = ""
    if isinstance(features, list):
        for feat in features:
            if not isinstance(feat, dict):
                continue
            polygons.extend(_geojson_polygons_to_latlng(feat.get("geometry")))
            props = feat.get("properties") or {}
            if isinstance(props, dict):
                if not jibun:
                    jibun = str(props.get("jibun") or props.get("jibun_nm") or "").strip()
                if not addr:
                    addr = str(props.get("addr") or props.get("addr_nm") or "").strip()
    if not polygons:
        return jsonify(ok=False, reason="not_found", pnu=pnu, polygons=[])
    if not jibun and addr:
        parts = addr.split()
        jibun = parts[-1] if parts else ""
    payload = {"ok": True, "pnu": pnu, "polygons": polygons, "jibun": jibun, "addr": addr}
    _cache_write(ckey, payload)
    return jsonify(payload)


@app.get("/api/tile")
def tile_proxy():
    try:
        z = max(10, min(19, int(request.args.get("z", "16"))))
        x = int(request.args.get("x", "0"))
        y = int(request.args.get("y", "0"))
    except Exception:
        return Response(b"", status=400)

    n = 2 ** z
    if x < 0 or x >= n or y < 0 or y >= n:
        return Response(b"", status=404)

    cache_dir = os.path.join(DATA_DIR, "tiles", str(z))
    os.makedirs(cache_dir, exist_ok=True)
    cache_path = os.path.join(cache_dir, f"{x}_{y}.png")
    if os.path.exists(cache_path):
        try:
            with open(cache_path, "rb") as f:
                return Response(f.read(), mimetype="image/png", headers={"Cache-Control": "public, max-age=86400"})
        except Exception:
            pass

    url = f"https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    try:
        r = requests.get(url, headers={"User-Agent": "BibiMapExplorer/1.0"}, timeout=5)
        if r.status_code == 200 and r.content:
            try:
                with open(cache_path, "wb") as f:
                    f.write(r.content)
            except Exception:
                pass
            return Response(r.content, mimetype="image/png", headers={"Cache-Control": "public, max-age=86400"})
    except Exception:
        pass
    return Response(b"", status=502)


@app.get("/api/map_image")
def map_image():
    try:
        lat = float(request.args.get("lat", "35.196113"))
        lng = float(request.args.get("lng", "129.064295"))
        z = max(12, min(18, int(request.args.get("zoom", "16"))))
    except Exception:
        lat, lng, z = 35.196113, 129.064295, 16

    n = 2 ** z
    xf = (lng + 180.0) / 360.0 * n
    lat_rad = math.radians(lat)
    yf = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    cx, cy = int(xf), int(yf)
    px_in_center = (xf - cx) * 256.0
    py_in_center = (yf - cy) * 256.0

    coords = [(cx + dx, cy + dy, dx + 1, dy + 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]

    def fetch_tile(item):
        tx, ty, gx, gy = item
        url = f"https://tile.openstreetmap.org/{z}/{tx}/{ty}.png"
        try:
            r = requests.get(url, headers={"User-Agent": "BibiMapExplorer/1.0"}, timeout=5)
            if r.status_code == 200 and r.content:
                return gx, gy, Image.open(io.BytesIO(r.content)).convert("RGBA")
        except Exception:
            pass
        return gx, gy, None

    canvas = Image.new("RGBA", (768, 768), (232, 238, 245, 255))
    with ThreadPoolExecutor(max_workers=9) as ex:
        for gx, gy, im in ex.map(fetch_tile, coords):
            if im is not None:
                canvas.paste(im, (gx * 256, gy * 256))

    target_x = 256.0 + px_in_center
    target_y = 256.0 + py_in_center
    w, h = 640, 440
    left = max(0, min(768 - w, int(round(target_x - w / 2))))
    top = max(0, min(768 - h, int(round(target_y - h / 2))))
    cropped = canvas.crop((left, top, left + w, top + h))

    pin_x = int(round(target_x - left))
    pin_y = int(round(target_y - top))
    draw = ImageDraw.Draw(cropped)
    draw.ellipse((pin_x - 14, pin_y - 14, pin_x + 14, pin_y + 14), fill=(37, 99, 235, 70))
    draw.ellipse((pin_x - 9, pin_y - 9, pin_x + 9, pin_y + 9), fill=(255, 255, 255, 255))
    draw.ellipse((pin_x - 6, pin_y - 6, pin_x + 6, pin_y + 6), fill=(37, 99, 235, 255))

    buf = io.BytesIO()
    cropped.convert("RGB").save(buf, format="JPEG", quality=86, optimize=True)
    return Response(buf.getvalue(), mimetype="image/jpeg", headers={"Cache-Control": "public, max-age=300"})


# ─────────────────────────────────────────────────────────────────────────────
# [2026.12.26.4] 공동주택 전유부 호실 · 평형별 추정가 · 사업성 분석 · 등기부 OCR
# ─────────────────────────────────────────────────────────────────────────────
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
            "supply_p": round(supply / PY_SQM, 1),
            "supply_pyeong": int(round(supply / PY_SQM)),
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
    hit = _cache_read(ck, EXPOS_TTL_SEC)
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
        _cache_write(ck, out)
        return out
    partial = bool(total and len(rows_all) < total)
    if partial and total > EXPOS_LARGE_TOTAL:
        # 대형 단지(예: 아파트 700세대)는 호실 전체 명세를 다 받을 수 없다(페이지당 100행 제한).
        # 이런 단지는 '건물' 탭 동별 층별현황(dong_data)으로 보여 주고, 호실 명세는 생략한다.
        out["note"] = "대형 단지(전유부 %d행)라 호실 전체 명세 대신 동별 층별현황으로 표시합니다." % total
        out["large"] = True
        _cache_write(ck, out)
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
    _cache_write(ck, out)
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
    hit = _cache_read(ck, EXPOS_DONG_TTL_SEC)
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
        _cache_write(ck, out)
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
        _cache_write(ck, out)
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
    hit = _cache_read(ck, DONG_TTL_SEC)
    if hit is not None:
        return hit
    phit = _cache_read(ck + ":partial", 600)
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
        _cache_write(ck, out)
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
        _cache_write(ck, out)
    else:
        # 부분 수집은 10분만 캐시(곧 다시 시도해 전체를 채운다)
        _cache_write(ck + ":partial", out)
    return out


def _apt_area_clusters(areas):
    """전용면적 목록 → 비슷한 면적(±1㎡ 또는 ±2%)을 한 평형으로 묶은 군집 목록(오름차순)."""
    vals = sorted(a for a in (areas or []) if a and a > 0)
    clusters = []
    for a in vals:
        if clusters:
            mean = sum(clusters[-1]) / len(clusters[-1])
            if (a - clusters[-1][-1]) <= max(1.0, mean * 0.02):
                clusters[-1].append(a)
                continue
        clusters.append([a])
    return clusters


def _apt_pyeong_types(exact_trades, similar_trades, prop_kind="아파트", full_trades=None, area_types=None, target_coord=None):
    """아파트(·다평형 공동주택) 전용면적 그룹(평형)별 추정가 — 각 그룹의 최근 실거래 중앙값으로 계산.

    [2026.12.26.5] 최근 20건(exact_trades)에 갇히지 않는다:
    · full_trades = 핀테이트 필지거래(전체 기간) + 국토부 실거래(10년) + 직방 단지 실거래(전체 평형)를 합친 목록
    · 전용면적이 비슷한(±1㎡ 또는 ±2%) 거래를 한 평형으로 묶어, 단지에 실제로 존재하는 모든 평형을 노출한다.
    [2026.12.26.6] 직방 areaInfos 공식 공급면적 기준으로 각 그룹의 대표 `공급평형`(supply_pyeong·supply_m2)을
    뽑고, 실거래 표본이 없는 분양 평형은 missing_pyeongs 로 따로 돌려준다. 결과는 (result, missing) 튜플.
    """
    def prep(t):
        if str(t.get("deal_type") or "") in ("전세", "월세"):
            return None
        amt = _man_from_amount(t.get("deal_amount"))
        try:
            area = float(t.get("area") or 0)
        except Exception:
            area = 0.0
        ym = str(t.get("deal_ym") or "")
        if amt <= 0 or area <= 0 or not (len(ym) == 6 and ym.isdigit()):
            return None
        return {"t": t, "area": area, "amount": amt}

    seen = {}

    def _sig(t):
        amt = re.sub(r"[^\d]", "", str(t.get("deal_amount") or ""))
        day = str(t.get("deal_day") or "").zfill(2)
        try:
            ar = round(float(t.get("area") or 0), 2)
        except Exception:
            ar = 0.0
        return (str(t.get("deal_ym") or ""), day, amt, str(t.get("floor") or ""), ar)

    def collect(rows):
        out = []
        for t in (rows or []):
            x = prep(t)
            if not x:
                continue
            s = _sig(t)
            if s in seen:
                prev = seen[s]
                # [2026.12.26.6] 같은 거래의 다른 출처(국토부 실거래 ↔ 직방 relay)가 먼저 들어와 있어도
                # 직방 areaInfos 의 공급면적·공급평형·room_type_id 정보는 기존 항목에 보태 준다.
                if isinstance(prev, dict):
                    for fld in ("supply_p_raw", "supply_m2_raw", "room_type_id"):
                        if not prev.get(fld) and t.get(fld):
                            prev[fld] = t.get(fld)
                continue
            seen[s] = t
            out.append(x)
        return out

    ex = collect(exact_trades)
    if full_trades:
        ex += collect(full_trades)
    if not ex:
        return [], []
    ex.sort(key=lambda x: (x["t"].get("deal_ym") or "", str(x["t"].get("deal_day") or "").zfill(2)), reverse=True)
    clusters = _apt_area_clusters([x["area"] for x in ex])
    cluster_of = {}
    for ci, cl in enumerate(clusters):
        for a in cl:
            cluster_of[a] = ci
    groups = {}
    for x in ex:
        ci = cluster_of.get(x["area"])
        if ci is None:
            continue
        groups.setdefault(ci, []).append(x)
    sims = []
    for t in (similar_trades or []):
        if t.get("kind") not in (None, "", prop_kind):
            continue
        x = prep(t)
        if x:
            sims.append(x)
    traded_ids = set(str(x["t"].get("room_type_id")) for x in ex if x["t"].get("room_type_id"))

    def _supply_of(g):
        """그룹(전용면적 평형) 거래들의 직방 areaInfos 공급면적 → 대표 공급평형(다수결 평형, 그 평형의 최소 ㎡)."""
        pairs = []
        for x in g:
            tt = x["t"]
            rp = str(tt.get("supply_p_raw") or "").strip()
            rm = str(tt.get("supply_m2_raw") or "").strip()
            if not rp or not rm:
                continue
            mp = re.match(r"\s*([\d.]+)", rp)
            mm = re.match(r"\s*([\d.]+)", rm)
            if not mp or not mm:
                continue
            try:
                pairs.append((int(round(float(mp.group(1)))), float(mm.group(1))))
            except Exception:
                continue
        if not pairs:
            return None, None
        cnt = {}
        for pv, _mv in pairs:
            cnt[pv] = cnt.get(pv, 0) + 1
        sup_p = sorted(cnt.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        m2s = [mv for pv, mv in pairs if pv == sup_p]
        return sup_p, (min(m2s) if m2s else None)

    out = []
    for ci in sorted(groups.keys()):
        g = groups[ci]
        areas = sorted(x["area"] for x in g)
        med_area = _pct(areas, 0.5)
        g_trades = [x["t"] for x in g]
        sim_same = [x["t"] for x in sims if abs(x["area"] - med_area) <= max(1.0, med_area * 0.07)]
        val = _apt_valuation(g_trades, sim_same, prop_kind=prop_kind, target_coord=target_coord)
        if not val:
            continue
        v = dict(val)
        period, _, _, _ = _period_of(g_trades)
        key = int(round(med_area / PY_SQM))
        v["pyeong_key"] = key
        v["pyeong"] = round(med_area / PY_SQM, 1)
        sup_p, sup_m2 = _supply_of(g)
        v["supply_pyeong"] = sup_p
        v["supply_m2"] = sup_m2
        v["label"] = ("공급 %d평" % sup_p) if sup_p else ("전용 %d평" % key)
        v["area_m2"] = round(med_area, 2)
        v["period"] = period
        v["trade_count"] = len(g_trades)
        out.append(v)
    # 면적 군집이 같은 정수 평으로 반올림되면 표본이 많은 쪽 하나만 남긴다.
    dedup = {}
    for v in out:
        k = v["pyeong_key"]
        if k not in dedup or v["trade_count"] > dedup[k]["trade_count"]:
            dedup[k] = v
    result = [dedup[k] for k in sorted(dedup.keys())]
    if area_types:
        # 직방 단지 평형 목록(areaInfos) 기준 전체 평형 유형 수 — 응답 메타로 함께 내려준다.
        for v in result:
            v["complex_area_type_count"] = len(area_types)
    # [2026.12.26.6] 분양 평형(areaInfos) 중 실거래 표본이 없는 평형 (예: 18평·21평 → `표본 없음: 18평 · 21평`)
    missing = []
    if isinstance(area_types, dict) and traded_ids:
        for rid, infos in area_types.items():
            if str(rid) in traded_ids:
                continue
            for inf in (infos or []):
                try:
                    inf = inf or {}
                    pm = re.match(r"\s*([\d.]+)", str(inf.get("p") or ""))
                    mm = re.match(r"\s*([\d.]+)", str(inf.get("m2") or ""))
                    if not pm:
                        continue
                    pv = int(round(float(pm.group(1))))
                    mv = float(mm.group(1)) if mm else 0.0
                    if pv > 0 and all(z["pyeong"] != pv for z in missing):
                        missing.append({"room_type_id": str(rid), "pyeong": pv, "m2": mv})
                except Exception:
                    continue
        missing.sort(key=lambda z: z["pyeong"])
    return result, missing


def _median_unit_from_dots(dots):
    units = []
    for x in dots or []:
        try:
            amt = float(x.get("dealAmount") or 0)
            area = float(x.get("area") or 0) or float(x.get("landArea") or 0)
        except Exception:
            continue
        if amt > 0 and area > 0:
            units.append(amt / 10000.0 / (area / PY_SQM))
    if not units:
        return None
    units.sort()
    return {
        "unit_man_py": round(_pct(units, 0.5), 1),
        "low": round(_pct(units, 0.25), 1),
        "high": round(_pct(units, 0.75), 1),
        "n": len(units),
    }


def _store_rent_sale_prices(lat, lng, radius=700):
    """직방 인근 상가 매물 → 매매 평당가(만원/평) · 임대 월세/보증금 평당가(만원/평) 중앙값."""
    res = {"sale": None, "rent": None, "deposit_man_py": None, "n_sale": 0, "n_rent": 0}
    try:
        raw = _zigbang_store_listings(lat, lng, radius) or []
    except Exception:
        raw = []
    if not raw:
        return res
    sales, rents, deps = [], [], []
    for it in raw:
        try:
            area = float(it.get("size_m2") or 0)
        except Exception:
            area = 0.0
        if area <= 0:
            continue
        py = area / PY_SQM
        try:
            sale = float(it.get("매매금액") or 0)
            dep = float(it.get("보증금액") or 0)
            rent = float(it.get("월세금액") or 0)
        except Exception:
            continue
        if sale > 0:
            sales.append(sale / py)
        if rent > 0:
            rents.append(rent / py)
            if dep > 0:
                deps.append(dep / py)
    if sales:
        res["sale"] = round(_pct(sorted(sales), 0.5), 1)
        res["n_sale"] = len(sales)
    if rents:
        res["rent"] = round(_pct(sorted(rents), 0.5), 1)
        res["deposit_man_py"] = round(_pct(sorted(deps), 0.5), 1) if deps else None
        res["n_rent"] = len(rents)
    return res


def compute_feasibility_business(zone, lat, lng, buildable):
    """사업성 분석 — 🏠 단독(통건물) 예상 매매가·임대수익 / 🏢 공동(구분) 층별 분양가·임대 (참고 추정)."""
    if not isinstance(buildable, dict):
        return None
    try:
        gfa_py = float(buildable.get("max_gfa_pyeong") or 0)
        gfa_m2 = float(buildable.get("max_gfa_m2") or 0)
        foot_py = float(buildable.get("max_footprint_pyeong") or 0)
        foot_m2 = float(buildable.get("max_footprint_m2") or 0)
    except Exception:
        return None
    if gfa_py <= 0 or foot_py <= 0:
        return None
    floors = int(buildable.get("est_floor_round") or buildable.get("est_floor_down") or 0)
    if floors <= 0:
        ratio = buildable.get("floor_ratio") or 0
        floors = max(1, int(round(float(ratio or 1))))
    bc = buildable.get("build_cost") or {}
    cost_mid = int(round(((bc.get("total_low_man") or 0) + (bc.get("total_high_man") or 0)) / 2.0))
    z = str(zone or "")
    is_res = ("주거" in z)
    try:
        lat_f, lng_f = float(lat), float(lng)
    except Exception:
        lat_f = lng_f = None
    res_sale = res_rent = None
    store_prices = {"sale": None, "rent": None, "deposit_man_py": None, "n_sale": 0, "n_rent": 0}
    com_sale = None
    if lat_f and lng_f:
        try:
            rd = _fintate_nearby_dots(lat_f, lng_f, "연립·다세대") or []
            res_sale = _median_unit_from_dots(rd)
        except Exception:
            res_sale = None
        try:
            rrd = _fintate_rent_dots(lat_f, lng_f, "연립·다세대", 500) or []
            rents, deps = [], []
            for x in rrd:
                d = _haversine_m(lat_f, lng_f, x.get("lat"), x.get("lon"))
                if d is None or d > 500:
                    continue
                if x.get("monthlyRent", 0) > 0 and x.get("area", 0) > 0:
                    rents.append(x["monthlyRent"] / x["area"] * PY_SQM / 10000.0)
                    deps.append(x["deposit"] / x["area"] * PY_SQM / 10000.0)
            if rents:
                res_rent = {
                    "unit_man_py": round(_pct(sorted(rents), 0.5), 1),
                    "deposit_man_py": round(_pct(sorted(deps), 0.5), 1) if deps else None,
                    "n": len(rents),
                }
        except Exception:
            res_rent = None
        try:
            cd = _fintate_nearby_dots(lat_f, lng_f, "상업·업무") or []
            cd = [x for x in cd if str(x.get("structureType") or "") != "집합"]
            com_sale = _median_unit_from_dots(cd)
        except Exception:
            com_sale = None
        store_prices = _store_rent_sale_prices(lat_f, lng_f, 700)

    notes = []
    # ── 🏠 단독(통건물): 연면적 전체를 한 덩어리로 본 예상 매각가 + 전체 임대수익 ──
    single = {"sale_total_man": None, "sale_unit_man_py": None, "sale_basis": "", "sale_note": ""}
    if is_res:
        if res_sale:
            # 주거 거래는 전용면적 평당가 → 연면적의 75%를 전용면적으로 가정해 환산
            e_unit = res_sale["unit_man_py"]
            sale = int(round(gfa_py * 0.75 * e_unit))
            single.update({
                "sale_total_man": sale,
                "sale_total_low_man": int(round(gfa_py * 0.75 * res_sale["low"])),
                "sale_total_high_man": int(round(gfa_py * 0.75 * res_sale["high"])),
                "sale_unit_man_py": e_unit,
                "sale_basis": "연립·다세대 전용면적 실거래 %d건 중앙값 %.1f만원/평 (핀테이트 · 반경 500m)" % (res_sale["n"], e_unit),
                "sale_note": "연면적 %.1f평의 75%%를 전용면적으로 가정해 주변 전용면적 평당가를 곱했습니다." % gfa_py,
            })
        else:
            single["sale_note"] = "주변 연립·다세대 실거래 표본이 없어 예상 매각가를 계산하지 않았습니다."
            notes.append(single["sale_note"])
    else:
        if com_sale:
            sale = int(round(gfa_py * com_sale["unit_man_py"]))
            single.update({
                "sale_total_man": sale,
                "sale_total_low_man": int(round(gfa_py * com_sale["low"])),
                "sale_total_high_man": int(round(gfa_py * com_sale["high"])),
                "sale_unit_man_py": com_sale["unit_man_py"],
                "sale_basis": "주변 상업·업무 건물 실거래 %d건 중앙값 %.1f만원/평 (핀테이트 · 반경 500m)" % (com_sale["n"], com_sale["unit_man_py"]),
                "sale_note": "연면적 %.1f평 × 주변 상업·업무 건물 평당 실거래가(건물면적 기준)입니다." % gfa_py,
            })
        elif store_prices.get("sale"):
            sale = int(round(gfa_py * store_prices["sale"]))
            single.update({
                "sale_total_man": sale,
                "sale_unit_man_py": store_prices["sale"],
                "sale_basis": "직방 인근 상가 매매 호가 %d건 중앙값 %.1f만원/평 (반경 700m)" % (store_prices["n_sale"], store_prices["sale"]),
                "sale_note": "연면적 %.1f평 × 직방 상가 매매 호가 평당가입니다." % gfa_py,
            })
        else:
            single["sale_note"] = "주변 상업·업무 실거래·상가 매매 호가 표본이 없어 예상 매각가를 계산하지 않았습니다."
            notes.append(single["sale_note"])
    ry = buildable.get("rent_yield") or None
    single["rent"] = ry if (ry and ry.get("available")) else None
    single["rent_unavailable_note"] = "" if single["rent"] else ((ry or {}).get("note") or "주변 임대 표본이 부족해 임대수익을 계산하지 않았습니다.")

    # ── 🏢 공동(구분): 층별 분양가(매매) / 층별 보증금·월세 ──
    upper_use_res = is_res
    up_sale_unit = (res_sale or {}).get("unit_man_py") if upper_use_res else (
        (com_sale or {}).get("unit_man_py") or store_prices.get("sale")
    )
    up_sale_low = (res_sale or {}).get("low") if upper_use_res else (com_sale or {}).get("low")
    up_sale_high = (res_sale or {}).get("high") if upper_use_res else (com_sale or {}).get("high")
    up_sale_basis = (
        ("연립·다세대 전용 실거래 %.1f만원/평" % res_sale["unit_man_py"]) if (upper_use_res and res_sale)
        else (("상업·업무 실거래 %.1f만원/평" % com_sale["unit_man_py"]) if com_sale else "표본 없음")
    )
    up_rent_unit = (res_rent or {}).get("unit_man_py") if upper_use_res else store_prices.get("rent")
    up_dep_unit = (res_rent or {}).get("deposit_man_py") if upper_use_res else store_prices.get("deposit_man_py")
    up_rent_basis = (
        ("주거 월세 실거래 %.1f만원/평" % res_rent["unit_man_py"]) if (upper_use_res and res_rent)
        else (("직방 상가 월세 호가 %.1f만원/평" % store_prices["rent"]) if store_prices.get("rent") else "표본 없음")
    )
    # 1층 상가: 직방 상가 매매 호가 → 없으면 상업·업무 실거래
    g_sale_unit = store_prices.get("sale") or (com_sale or {}).get("unit_man_py")
    g_sale_low = store_prices.get("sale_low") or (com_sale or {}).get("low")
    g_sale_high = store_prices.get("sale_high") or (com_sale or {}).get("high")
    g_sale_basis = (
        ("직방 상가 매매 호가 %.1f만원/평" % store_prices["sale"]) if store_prices.get("sale")
        else (("상업·업무 실거래 %.1f만원/평" % com_sale["unit_man_py"]) if com_sale else "표본 없음")
    )
    g_rent_unit = store_prices.get("rent")
    g_dep_unit = store_prices.get("deposit_man_py")
    g_rent_basis = ("직방 상가 월세 호가 %.1f만원/평" % store_prices["rent"]) if store_prices.get("rent") else "표본 없음"

    flist = []
    per_floor_m2 = foot_m2
    per_floor_py = foot_py
    if floors > 1:
        per_floor_m2 = round(gfa_m2 / floors, 1)
        per_floor_py = round(gfa_py / floors, 1)
    for fl in range(floors, 0, -1):
        is_ground = (fl == 1)
        if is_ground:
            unit_sale, unit_low, unit_high = g_sale_unit, g_sale_low, g_sale_high
            sale_basis = g_sale_basis
            rent_unit, dep_unit, rent_basis = g_rent_unit, g_dep_unit, g_rent_basis
            use = "근린생활시설(상가)" if (g_sale_unit or rent_unit) else ("주거" if is_res else "상업·업무")
            if not (g_sale_unit or rent_unit):
                unit_sale, unit_low, unit_high = up_sale_unit, up_sale_low, up_sale_high
                sale_basis = up_sale_basis
                rent_unit, dep_unit, rent_basis = up_rent_unit, up_dep_unit, up_rent_basis
                use = "주거" if is_res else "상업·업무"
        else:
            unit_sale, unit_low, unit_high = up_sale_unit, up_sale_low, up_sale_high
            sale_basis = up_sale_basis
            rent_unit, dep_unit, rent_basis = up_rent_unit, up_dep_unit, up_rent_basis
            use = "주거(다가구·원룸)" if upper_use_res else "상업·업무"
        row = {
            "floor": "%d층" % fl, "use": use, "area_m2": per_floor_m2, "area_py": per_floor_py,
            "sale_unit_man_py": unit_sale, "sale_basis": sale_basis,
            "rent_unit_man_py": rent_unit, "deposit_unit_man_py": dep_unit, "rent_basis": rent_basis,
        }
        if unit_sale:
            row["sale_man"] = int(round(per_floor_py * unit_sale))
            if unit_low and unit_high:
                row["sale_low_man"] = int(round(per_floor_py * unit_low))
                row["sale_high_man"] = int(round(per_floor_py * unit_high))
        if dep_unit:
            row["deposit_man"] = int(round(per_floor_py * dep_unit))
        if rent_unit:
            row["rent_man"] = int(round(per_floor_py * rent_unit))
        flist.append(row)
    sale_total = sum(r.get("sale_man") or 0 for r in flist) or None
    dep_total = sum(r.get("deposit_man") or 0 for r in flist) or None
    rent_total = sum(r.get("rent_man") or 0 for r in flist) or None
    annual = (rent_total * 12) if rent_total else None
    divided = {
        "floor_count": floors, "floors": flist,
        "sale_total_man": sale_total, "deposit_total_man": dep_total, "rent_total_man": rent_total,
        "annual_rent_man": annual,
        "cost_mid_man": cost_mid or None,
        "yield_pct": (round(annual * 100.0 / cost_mid, 2) if (annual and cost_mid) else None),
        "model": (
            ("1층 상가 + 2~%d층 주거(다가구·원룸)" % floors if floors > 1 else "1층 상가") if is_res
            else ("전 층 상업·업무·상가")
        ),
        "note": "층별 면적은 연면적을 층수로 나눈 참고치이며, 층별 매매가·임대료는 주변 실거래·호가 중앙값을 곱해 계산했습니다. 층·위치·전용률에 따라 달라집니다.",
    }
    return {"single": single, "divided": divided, "notes": notes}


# ── 등기부 PDF OCR (이미지 조각 PDF 자동 전환) ─────────────────────────────────
OCR_MAX_PAGES = 6
# 512MB 컨테이너(Cloudtype 프리티어)에서 4쪽 원본이 OOM 없이 통과하도록 렌더 해상도를 낮췄다(180→150 DPI).
OCR_DPI = 150
# 렌더 이미지의 최대 변(px) 상한 — 큰 페이지는 이 이하로 다시 렌더해 메모리 폭증을 막는다.
OCR_MAX_SIDE = 2000
# 검출(det) 입력의 긴 변 상한 — 이 모델의 메모리 피크를 좌우한다(1400 → 1150: 피크 495 → 390MB).
OCR_DET_LIMIT_SIDE = 1150
OCR_DET_THRESH = 0.3
OCR_DET_BOX_THRESH = 0.4
# 인식(rec) 배치 크기 — 배치는 그 배치에서 가장 긴 줄의 가로세로비에 맞춰 너비가 늘어나므로(예: 1200x30 → 48x1920),
# 폭이 넓은 줄이 여러 장 한 배치에 묶이면 메모리가 배수로 늘어난다. 1장씩 처리.
OCR_REC_BATCH_NUM = 1
# onnxruntime CPU 메모리 아레나 — False면 호출마다 malloc/free(피크 낮음), True면 재사용 풀(측정 시 피크 더 높았음 555MB)
OCR_ENABLE_CPU_MEM_ARENA = False
_OCR_ENGINE = None
_OCR_LOCK = None
# 마지막 _pdf_extract_text_auto 실행 때 OCR이 실패한 이유(비민감 진단용, 최대 160자)
_PDF_LAST_OCR_ERR = ""
# 마지막 OCR 실행 상세(비민감): 페이지별 예외·반환 형식·단계·RSS 요약만 담는다(원문 글자·개인정보 없음).
_PDF_LAST_OCR_DIAG = {}
_OCR_DIAG_FILE = "/tmp/bibi_ocr_last.json"
_OCR_RUN_LOCK = None
# 셀프테스트용 합성 한글 문구와 1비트 PNG(1489x2105, 개인정보 없는 테스트 그림 2줄)
OCR_SELFTEST_TEXT = "등기사항전부증명서 테스트"
_OCR_SELFTEST_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAABdEAAAg5AQAAAADC7hGIAAATPklEQVR42u3dwW7jSH7H8V9RTIsHY0zsqYH0rIlgDzkFPs5hMmb6EOxDBIiBvMDmNLPAZFx2"
    "Gtg+7KEfwXkTutGH3psfgRoMEN+W7vSBMihWDkVJpETZ7s6aVG++BLptS5T6o9Kf//pXyV1lnL7U4zzQl3tgx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFj"
    "x44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFj"
    "x44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs/6/tLmr9EEqz5tt5cv+Thj3fjdXu"
    "V83X3D7uvL+GmLlNh7VfGWNM/ODj5omki+Z0w7X61PZzY0zflbq6+Xb7vovR7I9KFU5SIUkqdlzPi798cO2yLzba99wsTLT3MeOcc8XWrbuy44krp8713DHr"
    "jy2u1c+zn9VTl3dvqsayf3anPTOS+UlSKUmalovQyN3zgGk5VLtPnCs3r4Id/3j90L9hh4+ZR7ZTsSu6VrHlRoj3x+WJ3O39tbrYdWaWpftu/8Ulneg+cs5Z"
    "Sc4mTWwcumxHn2tHtl/qpjcl1ia+2fN2d1aVdJ5KUqc4+BhEd/c/tFY2uL1Iu4mwPxe+CUN3f0xUyoeyG2N6qq7KVD6fVN2XsLDPA73uXLtbj33uRyvGmGDg"
    "mGmsX016W/eVEmPnaXfktdlPFIPHTOedLmOlVpLKzXSe6YEcWfymHP5ate1OMVEinWWS1CkOJtKx19+adPMV+zZ4WQ1pj3oDN5OkIunGzgvpq13lWtw8rB7I"
    "ftI/9pDkJXmaLccWxkppLpmsL9TOzTK7njtJmjrn6qFixqwrqfYQKO5ExYkkndj2m3PiNjov2XToeLe9FW72+hOzxsdAaT6w3QUb5bfvq877a+O5CZt6ZvOl"
    "FaGSm8HzTF/GdArvHjnQMEeFJCWR4rtB7DNjjJ/eqMNW6ZVEhdffBYGzzZXnas396a1+OChXI1vf8epYBy4dtt2XSTnOJJep9H1TGRpdPjDJ1K2dlSrQ+4Fj"
    "xjdm6cvzcO4nta4j2Xsv1r/Z7IiMlbEDx3sZt19C0JyaxjqNe/LpslPYzuDPJKXRsPZimV2KJtmHTW0Q3/uE0YY+fi7pm6aO/Mu+AZv2I+eccy6Xct8f5WHZ"
    "9DnPJclmOmh1VFN/etm6Ss42nvFU0rN42HZfDqGbpvpGp037T+5LGmWcdtv20EoyT9I57Z4Xsz5lZN9VTQtLkv5Zkp1r4R836V6YJ3syXnVmWVJ1Avibh2aa"
    "kiQbyr6z3e+CZb5+5NzRVXpYSHm6Y3Q6cQO0+8In8tK/qjqQXQVw0pcmmnl2l+qDpEzDTXls29/5Sr3wKbkK1RTstyY86nmCW+kXSfoguVSyNlpdAx8Ht6f+"
    "H730aa2MlFw3Q49FKmlmfQS4eupcJV1LC9t0B7kWRuHy+riNh7Yv/B9nfRa/jhWXy9uve54gbQaDl5JuVAUKmuma83jwmKl8Tr9rRv9Z0hQFH9U7q+2W9bE9"
    "cnmlm1DmyebbH7SXxtXKdLPsvlOF0bJEuOubvTlzWeFfwItacSSdj5Yji69k8pPVi0pPFMSSlB8W82VFNV2nwWpi9U0puYk0kaJYejlenjmW4kLxwWrA3bwD"
    "x5r2PcGBFFZNI5wpTKTjzRHAYPY89WVvI/i7pppSlkmZ7a2Ug1btm0kHy6Ju+H7VSqEUpaupo/WMR9LzBEkzGRJJSjXZNVNS+0Yy9ZPGTDP8GSpZPIE92D3+"
    "33u7PtVeSk/1+cbj7fbTEkTu+6dgH9o9yfo/FXbqm59WVDQ55k79vZIfFDrjv9RPm2eupaKnFEnTTGlP2vsofQwl43zJM2q7xx/kkr5k+F5z4wdS7d+FCxdW"
    "byKfLH8JRrZHzgR9n8Ik897fWwp0bmwsyc5MEo5sD3cklbiZJurrepKm841Gtk+aPz11S68ta/7EalUyy/mNbFj7uiLZfk2/67n9uHmpX21+djNGfv92x6/E"
    "FJrY5cRZ64RD6VtJMtnOz8ye6jCj/fbL//k453f3sWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07"
    "duzYsWPHjh07duzYsWPHjh07duzYsWPHjh07duzYsWN/nP3dzrM7m2Yu0vZPP/svt3vQ7vEDj3OdrZhWm2n+/CXEzAe9af30/v0+xMxtexv421R6LV1JumhH"
    "w5VU+MXKb1NpZpXefcp7Nki7X7/X4vdSmsidrULkQkoT5T9VzRm6vHSdvYacJNe7Ae1A9lKS0kqV7EKF7lYb2zmrhQpdnf/UnOHsTT3NrKS5iUeNmcPyJG/a"
    "Tk61SmWVSr937a2x0gepUim/VrlTrVpV9fw4k1Sq1L5cq3XgVCgvo2q5I5KkQiqjSqGS5owqkJJoH67VJbuSVH2dKa+K4nsp/74VDsX3y++qrzOVX78r0zDf"
    "fP+ce/I34d7l5k8T+zKQsYGMTaVD91qKJWMDVcr/1p/x76d/v75Kf15dK+O1e1VLCm2sTOWvlOrtain+w0y/Uqp/PHvZnFHYWDbYi5gp8/NUKv9V0kTKAqOD"
    "zd3WDuSUXITNGdvxNnK8F3EqrRbaT/Sqe3eiuLkv0mz7TRvNXkjSpc3vf9xBZ4MAW2/G2yj2QmeZ3PlBs1PdK/3YqhfW9dfEZTufM/W1RTy4fVZK+vAsmHeq"
    "xp78vWjqnrdSlFVJ64o5Gqvdg0rSm8goWWe7rfjJF8aE69pB1827NE8kFW/sSPbsJ0n2WH4DNZ8ZjXSh9hYZph0gMxveJqkkmeeS9F/KpMMdG4w/pd29OpFk"
    "Mx13wtWdWWnqOg162ny9vAw6u5nY6Hqcdq+jJJWmm5vE323l8cnyhThbGNvsZhJJckFYjmP/GMfX0g/Ndq+FbS7Hshvzb1dpprC1Sp363Uzcf+fS3cHkbhx7"
    "saMk/F2xObieL0uhF5WOWrH9PtZZOs61mrb3Bp4tk7z5ozRb122v2mf828YTJEqHCfjNOjK2vVt/PwvK3h3uJJmzQJJ+vbpUz7b25Bmo3SdS+q1b7rP+dtkz"
    "RWarq5pW/lLY3O1pIh3Eul12AAPaD1aVYKVl5lvWJ5Nsu1L0Z8yMWT3Rv0iTy3Hi/V1rXsz5pqtiPxJa1YdVLH2rSbY6o1tjSiNdq50jWnM2fLfGmFQ7t8oy"
    "zrlqFPvEuUNXSbVPOeVmM65vaM44ci7fm7F2ZxDRJO/X3RK/b5gR7I+9TPSjXim3ptvL51aHPibKRN+pr0Qbxb7wcezb1393tXnO+oYi1XjHve2e+wx4sXn7"
    "xeYZs/YM7H7Yr6TvXORC6Uc/cvqhnTqbM46aHkzStB7XPnHrkehFUxZvzFvUkZb95oVapfthKT8DbMLR292FkqtVxdJJZyIgbp8RZ1ZmvcOn/3plTOu6GcFe"
    "z02ShHE5M1a/WXqvTqJytpwwqOcm0Z/CPbxWK0mxkkJSkicbMzhnzmWqJEVlNJL9oTaLfG0S7y5Rwu5nNBM/AejGsC+MJlX7fjuTdCCrefeedc2bjNTuyz11"
    "V0cmTZxzh8uf/+C/TJ2z/h5/FGq2pnTuyhczZ845NyvcYMfDk88/qDWH1Ht8t5f96qcfvx7Svmsf0PgzZ7VuDwej79wH9HMn5A6/3Jj5kuMdO3bs2LFjx44d"
    "O3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LFjx44dO3bs2LF/qXaXtH543fvtcvnXud0ve4d+/+p+t3sYMy5pLZd71Vod5/7DGTPQ"
    "mq8Pg+ZmvUTIav3lreP1xs8zY8zQ9sXWqg7t/+3s11++NcbEcp3GtZIGWxDivnZ320uDGOdybay/7F/r1uoER85pT2Km/Zq2lx2oBlul83Psh+sFCetJ9th0"
    "eDTCOoaT8iyv1tebpNb/3a5eHGeSDmfuP/tg0wHWh3qw3U19lPee3bPY3ln1cA8wYryvkl3P+sv7Xs/kj7mK98zeTnY+be5eAqPe03Z/ax7MLrXbU/tjjsRX"
    "D9E+2Nsx8ErSyXpFpb6jim27lBnV/udWYdJa2Nj2+BexpPK32dYdxTj2ut2AtVxvvPsi7fxAkq5tLk0HWK/+E+O9in15aeLO2tGdtyALb1pV29OXA/fZTauf"
    "vElW3eb1zfapoSSdB9Xe5JmydXu+GnAs145uDwTP/qeQFs/Mf+zujp/q2BwsLCKdT6rKv/n+ptS1Xqh9Ld0eSX8s2g39S6Q0aXe/i1DStBw73hcTSVNXH7n1"
    "2tGSOmtEXcZKblqjPd+ZVePEzLetNm29Nc3a0T6sWsu8p6d6/gnVz5Pay1ZSzJ+3KpxWAila5xirZ5Hmj55LeKqxx8ms8gnwyr/5yenWSCp3fyikVlf6D5K5"
    "7jxNs1rsCO1eHHXaVNJVMNs4ddZaVj3WeiHeE1c4Z8eLmfa+F7uWO8uizch299c8Q12r8cMNdxEWGvfot7+NsvWb/85Hgl+9uLXedNAUNHtmf6XrvpuvWuuI"
    "1pG5k6TzzXeoOws7uH2xe0nMVUB/7OzPsEftHgW7Kof1Hcd6uY/2IDZvOjf8oCs/RbmuL6PUZ8WJ27N2T3Tad/NJKweGVi+0XH3fmIG71F77VXR1ZP4pu3+u"
    "KTG/N5Ot2ZmZMf7NGWodxsdOmI8YGk8+x7EP9sck563caJxzrj5ybtjl9zftR806u+1sv/lRzJlzzn0xMVNrsRwMPXzMhpoe+2v8XNvkj36Fh2PZH5EjT9zy"
    "r0cdZrBLwbgvNmTO+R0U7NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27NixY8eOHTt27Nix"
    "Y8eOHTt27NixP9XxvzMaAkCCY+FsAAAAAElFTkSuQmCC"
)


_OCR_MODEL_FILES = (
    "ch_PP-OCRv5_det_mobile.onnx",
    "korean_PP-OCRv5_rec_mobile.onnx",
    "ch_ppocr_mobile_v2.0_cls_mobile.onnx",
)
_OCR_MODEL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "ocr_models")


def _ocr_model_root_dir():
    """RapidOCR 모델은 첫 추론 때 로드된다. Cloudtype 컨테이너는 site-packages(rapidocr/models)가
    읽기 전용이라 pip 기본 경로에는 내려받지 못한다(PermissionError) → 저장소에 함께 둔 모델 폴더를 쓴다.
    모델이 모두 있으면 그 폴더(다운로드 생략), 아니면 쓰기 가능한 /tmp 폴더를 쓴다."""
    try:
        if all(os.path.exists(os.path.join(_OCR_MODEL_DIR, f)) for f in _OCR_MODEL_FILES):
            return _OCR_MODEL_DIR
    except Exception:
        pass
    return "/tmp/bibi_ocr_models"


def _ocr_models_info():
    try:
        d = _ocr_model_root_dir()
    except Exception:
        d = ""
    files = {}
    for f in _OCR_MODEL_FILES:
        try:
            files[f] = os.path.exists(os.path.join(d, f))
        except Exception:
            files[f] = False
    return {"dir": d, "files": files}


def _ocr_engine():
    global _OCR_ENGINE, _OCR_LOCK
    if _OCR_LOCK is None:
        import threading
        _OCR_LOCK = threading.Lock()
    if _OCR_ENGINE is not None:
        return _OCR_ENGINE
    with _OCR_LOCK:
        if _OCR_ENGINE is not None:
            return _OCR_ENGINE
        from rapidocr import RapidOCR
        from rapidocr.utils.typings import LangRec, ModelType, OCRVersion
        # onnxruntime 세션 메모리 절약 — RapidOCR 3.x config는 enable_cpu_mem_arena·intra/inter_op_num_threads를
        # 지원한다(enable_mem_pattern 키는 읽지 않고, 실측으로도 끄면 피크가 오히려 올라 484→522MB라 켜 둔 기본값 유지).
        _OCR_ENGINE = RapidOCR(params={
            "Global.log_level": "error",
            "Global.model_root_dir": _ocr_model_root_dir(),
            "Det.ocr_version": OCRVersion.PPOCRV5,
            "Det.model_type": ModelType.MOBILE,
            "Det.limit_type": "max",
            "Det.limit_side_len": OCR_DET_LIMIT_SIDE,
            "Det.thresh": OCR_DET_THRESH,
            "Det.box_thresh": OCR_DET_BOX_THRESH,
            "Rec.ocr_version": OCRVersion.PPOCRV5,
            "Rec.model_type": ModelType.MOBILE,
            "Rec.lang_type": LangRec.KOREAN,
            "Rec.rec_batch_num": OCR_REC_BATCH_NUM,
            "EngineConfig.onnxruntime.intra_op_num_threads": 1,
            "EngineConfig.onnxruntime.inter_op_num_threads": 1,
            "EngineConfig.onnxruntime.enable_cpu_mem_arena": bool(OCR_ENABLE_CPU_MEM_ARENA),
        })
        return _OCR_ENGINE


def _ocr_rows_from_result(boxes, txts):
    """OCR 조각(박스·글자)을 표의 행 단위로 묶어 줄 순서대로 합친다(등기부 표 파싱용)."""
    items = []
    for b, t in zip(boxes, txts):
        try:
            xs = [float(p[0]) for p in b]
            ys = [float(p[1]) for p in b]
        except Exception:
            continue
        t = str(t or "").strip()
        if not t:
            continue
        items.append({"x0": min(xs), "yc": sum(ys) / len(ys), "h": max(ys) - min(ys), "t": t})
    items.sort(key=lambda it: (it["yc"], it["x0"]))
    rows = []
    for it in items:
        if rows and abs(it["yc"] - rows[-1]["yc"]) <= max(12.0, 0.5 * min(it["h"], rows[-1]["h"])):
            rows[-1]["items"].append(it)
            rows[-1]["yc"] = sum(x["yc"] for x in rows[-1]["items"]) / len(rows[-1]["items"])
        else:
            rows.append({"yc": it["yc"], "h": it["h"], "items": [it]})
    out = []
    for r in rows:
        its = sorted(r["items"], key=lambda x: x["x0"])
        out.append(" ".join(x["t"] for x in its))
    return out


def _ocr_clean_text(text):
    t = (text or "").replace("\r", "\n")
    # 표 머리글자가 두 줄로 갈라진 경우 합치기: "[갑\n구 1 (소유권에 관한 사항)" → "[갑구 1 ..."
    t = re.sub(r"\[\s*(갑|을)\s*\n\s*구", lambda m: "[" + m.group(1) + "구", t)
    t = re.sub(r"\[\s*표\s*\n?\s*제\s*\n?\s*부", "[표제부", t)
    t = re.sub(r"\[\s*(갑|을)\s*\n\s*구", lambda m: "[" + m.group(1) + "구", t)
    # 숫자 사이에 끼는 OCR 공백 제거 ("1, 090, 000, 000원" → "1,090,000,000원")
    t = re.sub(r"(?<=[\d,])\s+(?=\d)", "", t)
    return t.strip()


def _ocr_rss_mb():
    try:
        with open("/proc/self/status", "r") as fh:
            for line in fh:
                if line.startswith("VmRSS:"):
                    return round(int(line.split()[1]) / 1024.0, 1)
    except Exception:
        pass
    return None


def _ocr_peak_rss_mb():
    """프로세스 수명 최대 상주메모리(VmHWM) — 512MB 한도 여유 판단용 비민감 수치."""
    try:
        with open("/proc/self/status", "r") as fh:
            for line in fh:
                if line.startswith("VmHWM:"):
                    return round(int(line.split()[1]) / 1024.0, 1)
    except Exception:
        pass
    return None


def _ocr_malloc_trim():
    """페이지 처리 후 glibc 힙을 OS에 반납한다(Linux 안전 폴백 · 실패하면 무시)."""
    try:
        import ctypes
        libc = ctypes.CDLL("libc.so.6")
        libc.malloc_trim(0)
    except Exception:
        pass


def _ocr_mem_limit_mb():
    for pth in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            with open(pth, "r") as fh:
                v = fh.read().strip()
            if v and v != "max" and v.isdigit() and int(v) < 10 ** 15:
                return round(int(v) / 1048576.0, 1)
        except Exception:
            continue
    return None


def _ocr_diag_save(d):
    """진행 중 진단을 /tmp에 즉시 기록 — OCR 도중 프로세스가 OOM으로 죽어도 마지막 단계가 남는다."""
    try:
        with open(_OCR_DIAG_FILE, "w") as fh:
            json.dump(d, fh, ensure_ascii=False)
    except Exception:
        pass


def _ocr_diag_load():
    try:
        with open(_OCR_DIAG_FILE, "r") as fh:
            j = json.load(fh)
        return j if isinstance(j, dict) else {}
    except Exception:
        return {}


def _ocr_unpack_result(res):
    """RapidOCR 3.x(RapidOCROutput: .boxes/.txts)와 구버전 튜플/리스트 반환을 모두 (boxes, txts, 타입명)으로 정리."""
    def _as_list(v):
        try:
            return list(v) if v is not None else []
        except Exception:
            return []

    if res is None:
        return [], [], "None"
    if hasattr(res, "boxes") or hasattr(res, "txts"):
        return _as_list(getattr(res, "boxes", None)), _as_list(getattr(res, "txts", None)), type(res).__name__
    seq = res
    # 구형태: (result, elapse) 튜플
    if isinstance(seq, tuple) and len(seq) == 2 and isinstance(seq[1], (int, float)):
        seq = seq[0]
    if hasattr(seq, "boxes") or hasattr(seq, "txts"):
        return _as_list(getattr(seq, "boxes", None)), _as_list(getattr(seq, "txts", None)), type(res).__name__
    boxes, txts = [], []
    try:
        for item in (seq or []):
            if item is None:
                continue
            if isinstance(item, dict):
                bb = item.get("box") or item.get("boxes") or item.get("points")
                tt = item.get("txt") or item.get("text")
            elif isinstance(item, (list, tuple)) and len(item) >= 2:
                bb, tt = item[0], item[1]
            else:
                continue
            if bb is not None and tt is not None:
                boxes.append(bb)
                txts.append(tt)
    except Exception:
        pass
    return boxes, txts, type(res).__name__


def _pdf_ocr_text(raw: bytes, diag=None, progress_cb=None):
    """PDF를 페이지 이미지로 렌더링해 한글 OCR로 읽는다(RapidOCR · PP-OCRv5 Korean). 실패 시 빈 문자열.
    페이지별 예외는 삼키지 않고 diag(page_errs)와 반환 오류 문자열로 남긴다.
    progress_cb(선택): 페이지 시작/완료마다 (done_pages, total_pages)로 호출(작업 상태 표시용)."""
    global _OCR_RUN_LOCK
    if _OCR_RUN_LOCK is None:
        import threading
        _OCR_RUN_LOCK = threading.Lock()

    def _ocr_progress(done, total):
        if progress_cb is None:
            return
        try:
            progress_cb(int(done), int(total))
        except Exception:
            pass

    d = diag if diag is not None else {}
    d["stage"] = "start"
    d["rss_before_mb"] = _ocr_rss_mb()
    d["peak_before_mb"] = _ocr_peak_rss_mb()
    d["mem_limit_mb"] = _ocr_mem_limit_mb()
    d["dpi"] = OCR_DPI
    d["max_side"] = OCR_MAX_SIDE
    _ocr_diag_save(d)
    try:
        import fitz
    except Exception:
        try:
            import pymupdf as fitz
        except Exception:
            return "", "PDF 이미지 렌더링 라이브러리(PyMuPDF)가 없습니다."
    try:
        import numpy as np
    except Exception:
        return "", "OCR용 numpy가 없습니다."
    try:
        engine = _ocr_engine()
    except Exception as e:
        d["stage"] = "engine"
        d["engine_err"] = (type(e).__name__ + ": " + str(e))[:120]
        _ocr_diag_save(d)
        return "", "OCR 엔진을 불러오지 못했습니다: " + str(e)[:80]
    d["stage"] = "open"
    parts = []
    try:
        doc = fitz.open(stream=raw, filetype="pdf")
    except Exception as e:
        d["stage"] = "open_err"
        d["open_err"] = (type(e).__name__ + ": " + str(e))[:120]
        _ocr_diag_save(d)
        return "", "PDF를 열지 못했습니다: " + str(e)[:80]
    page_errs = []
    pages_info = []
    try:
        d["page_count"] = int(doc.page_count)
        n = min(doc.page_count, OCR_MAX_PAGES)
        d["ocr_pages"] = int(n)
        _ocr_progress(0, int(n))
        for i in range(n):
            info = {"i": i + 1}
            pages_info.append(info)
            pix = arr = bgr = res = page = None
            d["stage"] = "ocr_p%d" % (i + 1)
            _ocr_diag_save(d)
            try:
                with _OCR_RUN_LOCK:
                    page = doc.load_page(i)
                    pix = page.get_pixmap(dpi=OCR_DPI, alpha=False)
                    # 최대 변이 OCR_MAX_SIDE를 넘으면 DPI를 낮춰 다시 렌더한다(512MB 컨테이너 메모리 보호).
                    if max(pix.width, pix.height) > OCR_MAX_SIDE:
                        try:
                            dpi2 = max(72, int(OCR_DPI * OCR_MAX_SIDE / float(max(pix.width, pix.height))))
                            pix = None
                            pix = page.get_pixmap(dpi=dpi2, alpha=False)
                        except Exception:
                            pass
                    info["pix"] = "%dx%dx%d" % (pix.width, pix.height, pix.n)
                    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                    if pix.n == 1:
                        bgr = np.repeat(arr[:, :, :1], 3, axis=2).copy()
                    else:
                        # n==3(BGR 변환) · n==4(알파 버림)
                        bgr = arr[:, :, :3][:, :, ::-1].copy()
                    res = engine(bgr)
                    boxes, txts, rtype = _ocr_unpack_result(res)
                    info["res"] = rtype
                    info["boxes"] = len(boxes)
                    info["txts"] = len(txts)
                    if boxes and txts:
                        rows = _ocr_rows_from_result(boxes, txts)
                        info["rows"] = len(rows)
                        parts.append("\n".join(rows))
                    info["rss_mb"] = _ocr_rss_mb()
                    info["peak_rss_mb"] = _ocr_peak_rss_mb()
            except Exception as e:
                msg = "p%d %s: %s" % (i + 1, type(e).__name__, str(e)[:120])
                page_errs.append(msg)
                info["error"] = msg
            finally:
                try:
                    del pix, arr, bgr, res, page
                except Exception:
                    pass
                pix = arr = bgr = res = page = None
                try:
                    import gc as _gc
                    _gc.collect()
                except Exception:
                    pass
                _ocr_malloc_trim()
                d["pages"] = pages_info
                d["page_errs"] = page_errs
                d["peak_rss_mb"] = _ocr_peak_rss_mb()
                _ocr_diag_save(d)
                _ocr_progress(i + 1, int(n))
    finally:
        try:
            doc.close()
        except Exception:
            pass
    d["stage"] = "done"
    d["pages"] = pages_info
    d["page_errs"] = page_errs
    d["rss_after_mb"] = _ocr_rss_mb()
    d["peak_rss_mb"] = _ocr_peak_rss_mb()
    _ocr_diag_save(d)
    text = _ocr_clean_text("\n".join(p for p in parts if p))
    if not text:
        if page_errs:
            return "", ("OCR 페이지 오류: " + "; ".join(page_errs))[:280]
        return "", "OCR로 글자를 읽지 못했습니다."
    return text, ""


def _pdf_extract_text_auto(raw: bytes, progress_cb=None):
    """일반 텍스트 추출 → 0자·너무 짧으면 자동으로 페이지 이미지 OCR로 전환.
    progress_cb(선택)는 OCR로 전환된 경우에만 페이지 진행마다 호출된다.

    반환: (text, mode) — mode: 'text' | 'ocr' | 'none'
    OCR 실패 사유(비민감)는 전역 _PDF_LAST_OCR_ERR(최대 280자)와 _PDF_LAST_OCR_DIAG에 남긴다(기존 호출처 2-튜플 호환).
    """
    global _PDF_LAST_OCR_ERR, _PDF_LAST_OCR_DIAG
    _PDF_LAST_OCR_ERR = ""
    _PDF_LAST_OCR_DIAG = {}
    text = _pdf_extract_text(raw)
    if text and len(text.strip()) >= 40:
        _PDF_LAST_OCR_DIAG = {"stage": "text", "text_len": len(text.strip())}
        _ocr_diag_save(_PDF_LAST_OCR_DIAG)
        return text, "text"
    diag = {}
    ocr_text, ocr_err = _pdf_ocr_text(raw, diag, progress_cb=progress_cb)
    _PDF_LAST_OCR_DIAG = diag
    if ocr_text and len(ocr_text.strip()) >= 40:
        return ocr_text, "ocr"
    if text and len(text.strip()) >= 20:
        return text, "text"
    if ocr_err:
        _PDF_LAST_OCR_ERR = str(ocr_err)[:280]
        try:
            app.logger.warning("registry pdf ocr failed: %s", ocr_err[:240])
        except Exception:
            pass
    elif ocr_text and ocr_text.strip():
        _PDF_LAST_OCR_ERR = ("OCR 인식 글자가 너무 짧습니다(" + str(len(ocr_text.strip())) + "자)")[:280]
    return "", "none"


def _ocr_selftest():
    """개인정보 없는 합성 한글 PDF 1장을 실제 _pdf_extract_text_auto() 파이프라인으로 돌려 결과만 요약한다."""
    out = {
        "expected": OCR_SELFTEST_TEXT,
        "matched": False,
        "mode": "none",
        "text_len": 0,
        "err": "",
        "text_sample": "",
        "sec": None,
        "rss_before_mb": _ocr_rss_mb(),
        "peak_rss_mb": _ocr_peak_rss_mb(),
        "mem_limit_mb": _ocr_mem_limit_mb(),
    }
    t0 = time.time()
    try:
        import base64
        import fitz
    except Exception:
        try:
            import pymupdf as fitz
        except Exception as e:
            out["err"] = "PDF 라이브러리 없음: " + type(e).__name__
            return out
    try:
        png = base64.b64decode(_OCR_SELFTEST_PNG_B64)
        doc = fitz.open()
        page = doc.new_page(width=595, height=842)
        page.insert_image(page.rect, stream=png)
        raw = doc.tobytes()
        doc.close()
    except Exception as e:
        out["err"] = ("합성 PDF 생성 실패: " + type(e).__name__ + ": " + str(e))[:200]
        return out
    try:
        text, mode = _pdf_extract_text_auto(raw)
    except Exception as e:
        out["err"] = ("파이프라인 예외: " + type(e).__name__ + ": " + str(e))[:200]
        out["sec"] = round(time.time() - t0, 1)
        out["diag"] = _PDF_LAST_OCR_DIAG
        return out
    text = text or ""
    out["mode"] = mode
    out["text_len"] = len(text)
    out["err"] = (_PDF_LAST_OCR_ERR or "")[:280]
    out["text_sample"] = text[:140]
    norm = lambda s: re.sub(r"\s+", "", s or "")
    out["matched"] = bool(norm(OCR_SELFTEST_TEXT) in norm(text))
    out["sec"] = round(time.time() - t0, 1)
    out["rss_after_mb"] = _ocr_rss_mb()
    out["peak_rss_mb"] = _ocr_peak_rss_mb()
    out["diag"] = _PDF_LAST_OCR_DIAG
    return out


@app.get("/api/ocr_diag")
def ocr_diag():
    """비민감 읽기 전용 OCR 진단 — 파이썬·패키지 import·RapidOCR 초기화·내장 셀프테스트(선택). env·개인정보는 반환하지 않는다."""
    import sys as _sys
    out = {
        "ok": True,
        "python_version": _sys.version.split()[0],
        "packages": {},
        "last_ocr_error": (_PDF_LAST_OCR_ERR or "")[:280],
        "rss_mb": _ocr_rss_mb(),
        "peak_rss_mb": _ocr_peak_rss_mb(),
        "mem_limit_mb": _ocr_mem_limit_mb(),
        "ocr_models": _ocr_models_info(),
    }
    for name in ("fitz", "numpy", "onnxruntime", "rapidocr"):
        try:
            mod = __import__(name)
            out["packages"][name] = {"ok": True, "version": str(getattr(mod, "__version__", "") or "")[:40]}
            continue
        except Exception as e:
            err = e
        if name == "fitz":
            try:
                mod = __import__("pymupdf")
                out["packages"][name] = {"ok": True, "version": str(getattr(mod, "__version__", "") or "")[:40], "via": "pymupdf"}
                continue
            except Exception as e2:
                err = e2
        out["packages"][name] = {"ok": False, "error": str(err)[:120]}
    if (request.args.get("init") or "").strip().lower() in ("1", "true", "yes"):
        try:
            eng = _ocr_engine()
            out["rapidocr_init"] = {"ok": bool(eng), "error": "" if eng else "빈 엔진"}
        except Exception as e:
            out["rapidocr_init"] = {"ok": False, "error": str(e)[:180]}
    if (request.args.get("selftest") or "").strip().lower() in ("1", "true", "yes"):
        out["selftest"] = _ocr_selftest()
    out["last_ocr_error"] = (_PDF_LAST_OCR_ERR or "")[:280]
    out["last_ocr_diag"] = _PDF_LAST_OCR_DIAG or _ocr_diag_load()
    out["rss_mb"] = _ocr_rss_mb()
    out["peak_rss_mb"] = _ocr_peak_rss_mb()
    out["dpi"] = OCR_DPI
    out["max_side"] = OCR_MAX_SIDE
    return jsonify(out)


@app.get("/api/exclusive_dong")
def exclusive_dong():
    """상가동 등 특정 동의 전유부(호실 명세)만 지연 조회 — 대형 단지에서 상가 탭 클릭 시 가볍게 호출."""
    pnu = (request.args.get("pnu") or "").strip()
    dong = (request.args.get("dong") or "").strip()
    if not (len(pnu) == 19 and pnu.isdigit()):
        return jsonify(ok=False, error="필지번호(PNU)가 필요합니다.", available=False, rooms=[], room_count=0), 400
    if not dong:
        return jsonify(ok=False, error="동 이름이 필요합니다.", available=False, rooms=[], room_count=0), 400
    info = _exclusive_dong_info(pnu, dong)
    res = dict(info)
    res["ok"] = bool(info.get("available"))
    return jsonify(res)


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


@app.get("/api/biz_status")
def biz_status():
    """[2026.12.27.1] 사업자등록번호 국세청 상태조회(선택) — DATA_GO_KR_KEY로 odcloud nts-businessman/status 호출.

    키 미신청·미승인·쿼터초과(403/404 등)여도 UI가 깨지지 않게 ok=False + 형식 검증 결과만 돌려준다.
    """
    bno = re.sub(r"\D", "", str(request.args.get("bno") or ""))
    if len(bno) != 10:
        return jsonify(ok=False, bno=bno, format_ok=False, error="사업자등록번호는 10자리 숫자여야 합니다."), 400
    fmt_ok = _biz_no_checksum_ok(bno)
    out = {
        "ok": False, "bno": bno, "format_ok": fmt_ok,
        "status": "", "status_text": "", "tax_type": "", "fallback": True,
        "note": "형식 검증만 완료 (국세청 API 미연동)",
    }
    if not fmt_ok:
        out["note"] = "번호 확인 필요 (체크섬 불일치)"
        return jsonify(out)
    key = os.environ.get("DATA_GO_KR_KEY") or os.environ.get("PUBLIC_DATA_KEY") or ""
    if not key:
        return jsonify(out)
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
            return jsonify(out)
        j = r.json() if r.text.strip().startswith("{") else {}
        rows = ((j.get("data") or []) if isinstance(j, dict) else [])
        row = rows[0] if rows and isinstance(rows[0], dict) else None
        if not row:
            out["api_status"] = 200
            return jsonify(out)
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
    return jsonify(out)


def _feasibility_exclusion(prop_kind, building):
    """사업성 분석 제외 대상 안내 — 아파트 단지·준공 10년 이하 신축 건물(2026.12.26.5)."""
    if (prop_kind or "") == "아파트":
        return {"kind": "apartment", "text": "대규모 아파트 단지는 개별 신축 사업성 분석 대상이 아닙니다."}
    b = building or {}
    apr = re.sub(r"\D", "", str(b.get("use_apr_day") or ""))
    try:
        yr = int(apr[:4]) if len(apr) >= 4 else int(b.get("approval_year") or 0)
    except Exception:
        yr = 0
    if yr > 0:
        elapsed = time.localtime().tm_year - yr
        if 0 <= elapsed <= 10:
            n = 1 if elapsed == 0 else elapsed
            return {
                "kind": "new", "age": elapsed, "years": n,
                "text": f"신축 건물(준공 {n}년차)은 재신축 사업성 분석 대상이 아닙니다.",
            }
    return None


@app.get("/api/legal_place")
def legal_place():
    """[2026.12.27.2] 확인·설명서 ⑤ 입지조건·⑦ 비선호시설 자동 조회."""
    lat = request.args.get("lat")
    lng = request.args.get("lng")
    out = _legal_place_info(lat, lng)
    return jsonify(out), (200 if out.get("ok") else 400)


@app.get("/api/lookup")
def lookup():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify(ok=False, error="지번이나 주소를 입력해 주세요."), 400
    places = run_maps_lookup(q)
    if not places:
        return jsonify(ok=False, error="해당 주소의 좌표를 찾지 못했습니다."), 404
    found = dict(places[0])
    # 도로명 주소(로·길) 조회이거나 지번/PNU가 비면, 좌표로 역지오코딩해 지번 주소 + PNU를 먼저 확보한다.
    road_like = _is_road_name_address(q) or _is_road_name_address(found.get("address") or "")
    if road_like or not extract_jibun(found.get("address") or ""):
        rev = _kakao_reverse_jibun(found.get("lat"), found.get("lng"))
        if rev and rev.get("jibun"):
            found["road_address"] = rev.get("road") or (found.get("address") if road_like else "")
            found["address"] = rev["jibun"]
            if rev.get("pnu"):
                found["pnu"] = rev["pnu"]
    places = [found] + [p for p in places[1:]]
    land = fetch_eum_land(found["address"], q)
    if isinstance(land, dict):
        # 토지이음 장애로 조례 상한을 못 받아도 법제처 원문으로 확인한 국토계획법 시행령 기본 상한을 참고값으로 내려준다.
        zfb = _canonical_zone(land.get("zone") or "") or (land.get("zone") or "").strip()
        if zfb in ZONE_LAW_LIMITS:
            bcr_pct, far_pct = ZONE_LAW_LIMITS[zfb]
            land["limitations"] = {
                "zone": zfb,
                "bcr": {"pct": bcr_pct, "article": ZONE_LAW_LIMITS_SOURCE["article_bcr"]},
                "far": {"pct": far_pct, "article": ZONE_LAW_LIMITS_SOURCE["article_far"]},
                "fallback": True,
                "fallback_note": ZONE_LAW_FALLBACK_NOTE,
                "law": dict(ZONE_LAW_LIMITS_SOURCE),
            }
        else:
            land["limitations"] = None
    building = find_building(q, found["address"])
    pnu_guess = (found.get("pnu") or "") or (land or {}).get("pnu") or pnu_from_query(found.get("address") or "") or pnu_from_query(q) or ""
    building_source = "국토교통부 건축HUB 건축물대장 색인" if building else ""
    building_source_note = ""
    cm_bld = None
    fintate_detail = None
    if not building and len(pnu_guess) == 19:
        # 2순위: 핀테이트 건축물대장(국토교통부 표제부·층별현황 원본 그대로).
        # 응답이 정상이고 buildings 가 비면 그 필지는 대장상 건축물이 없는 것으로 본다(콘마켓 안 부름).
        fintate_detail = _fintate_parcel_detail(pnu_guess)
        if fintate_detail is not None:
            fb = _fintate_building_to_fields(fintate_detail, pnu_guess, q, found.get("address") or "")
            if fb:
                building = fb
                building_source = FINTATE_BUILDING_SOURCE
                building_source_note = _fintate_building_note(fintate_detail)
    if not building and fintate_detail is None and len(pnu_guess) == 19:
        # 3순위: 콘마켓 요약(핀테이트 응답 실패·제한 시에만).
        cm_bld = _cm_current_building(pnu_guess)
        if cm_bld:
            building = _cm_building_to_fields(cm_bld, pnu_guess, q, found.get("address") or "")
            building_source = CM_BUILDING_SOURCE
            building_source_note = CM_BUILDING_NOTE
    umd = extract_umd(found["address"]) or extract_umd(q) or extract_umd(found["address"]) or (extract_umd(building.get("plat_plc") or "") if building else "") or "사직동"
    if ("경산" in (found["address"] or "")) or ("경산" in q):
        umd = "경산평산동"
    jkey = extract_jibun(found["address"]) or extract_jibun(q)
    names = [
        (building.get("bld_nm") if building else ""),
        found.get("name") or "",
        (building.get("new_plat_plc") if building else "") or "",
    ]
    ctx = trade_context(umd, jkey, names, building)
    prop_kind = ctx["prop_kind"]

    store_data = _store_payload()
    store_pnu = pnu_guess

    danji_items = None
    if prop_kind in ("아파트", ""):
        danji_items = _zigbang_on_danjis(found["lat"], found["lng"])
    aug = augment_with_live_trades(
        ctx, store_pnu, found["lat"], found["lng"], land=land, umd=umd, danji_items=danji_items, building=building
    )
    prop_kind = aug["prop_kind"]
    if prop_kind in ("아파트", "") and danji_items is None:
        danji_items = _zigbang_on_danjis(found["lat"], found["lng"])
    stores = stores_for_pnu(store_pnu) if len(store_pnu) == 19 else []
    floor_data = _floor_payload()
    floors = floors_for_pnu(store_pnu) if len(store_pnu) == 19 else []
    floor_source = floor_data.get("source") or "국토교통부 건축HUB 건축물대장 층별현황"
    floor_fetched = floor_data.get("fetched")
    if not floors and fintate_detail is not None:
        floors = _fintate_floors(fintate_detail, _fintate_pick_building(fintate_detail))
        if floors:
            floor_source = FINTATE_FLOOR_SOURCE
            floor_fetched = ""
    if not floors and cm_bld:
        floors = _cm_floors(cm_bld)
        if floors:
            floor_source = CM_BUILDING_SOURCE
            floor_fetched = ""
    # 상가주택(상업·업무 + 층별 주거·상가 혼합) 판별 — 추정가 건물값 분리 계산·보조 배지에 사용
    shop_house = _shop_house_info(prop_kind, building, floors)
    # 공동주택 전유부(호실별 전용·공용면적) — 건설물대장 전유공용면적 API, 7일 캐시, 실패 시 자동 폴백
    exclusive_parts = None
    dong_data = None
    if prop_kind in ("아파트", "연립·다세대", "오피스텔") and len(store_pnu) == 19:
        try:
            exclusive_parts = _exclusive_parts_info(store_pnu)
        except Exception:
            exclusive_parts = None
        try:
            dong_data = _dong_data(store_pnu)
        except Exception:
            dong_data = None
    listings, listing_meta = build_listings(
        found["lat"], found["lng"], prop_kind, jkey, building, danji_items or [], umd, danji=aug.get("danji"),
        target_pnu=store_pnu, floors=floors, shop_house=shop_house,
    )
    valuation = compute_valuation(
        found, land, building, prop_kind, aug["exact_trades"], aug["similar_trades"],
        cm_rows=aug.get("cm_rows"), target_pnu=store_pnu, floors=floors, shop_house=shop_house,
        apt_full_trades=aug.get("apt_full_trades"), apt_area_types=aug.get("apt_area_types"),
    )
    rent_market = compute_rent_market(
        found["lat"], found["lng"], prop_kind,
        target_area=(valuation or {}).get("target_area") or 0,
        sale_est=(valuation or {}).get("est_total") or 0,
        building=building, umd=umd,
        rent_trades=aug.get("rent_trades") or [],
        danji_id=aug.get("danji_id"),
        similar_trades=aug.get("similar_trades") or [],
    )
    # 아파트 단지 필지에 상가 정보(입점 업체·대장 상가 층·주변 상가 매물)가 있으면 분리 표시용으로 함께 내려보낸다.
    apt_commercial = None
    if prop_kind == "아파트":
        try:
            apt_commercial = _apt_commercial_info(found["lat"], found["lng"], stores, floors, pnu=store_pnu, umd=umd)
        except Exception:
            apt_commercial = None
    floor_rent = compute_floor_rent(found["lat"], found["lng"], prop_kind, floors=floors, building=building)
    building_history = None
    if len(store_pnu) == 19:
        try:
            building_history = _permit_history_cached(store_pnu)
        except Exception:
            building_history = None
    feasibility_excluded = None
    try:
        feasibility_excluded = _feasibility_exclusion(prop_kind, building)
    except Exception:
        feasibility_excluded = None
    return jsonify(
        ok=True,
        place=found,
        places=places,
        land=land,
        building=building,
        building_history=building_history,
        building_source=building_source,
        building_source_note=building_source_note,
        prop_kind=prop_kind,
        exact_trades=aug["exact_trades"],
        nearby_trades=aug["nearby_trades"],
        similar_trades=aug["similar_trades"],
        trades_meta=aug["trades_meta"],
        similar_meta=aug["similar_meta"],
        listings=listings,
        listing_meta=listing_meta,
        valuation=valuation,
        shop_house=shop_house,
        exclusive_parts=exclusive_parts,
        dong_data=dong_data,
        apt_commercial=apt_commercial,
        stores=stores,
        store_pnu=store_pnu,
        store_stdr_ym=store_data.get("stdrYm"),
        store_source=store_data.get("source") or "소상공인시장진흥공단 상가(상권)정보",
        floors=floors,
        floor_pnu=store_pnu,
        floor_fetched=floor_fetched,
        floor_source=floor_source,
        floor_rent=floor_rent,
        rent_market=rent_market,
        feasibility_excluded=feasibility_excluded,
        has_public_api_key=True,
    )


# ── 비비 매물관리 (/manager · /admin) 멀티 중개사 인증·프로필·관리자 백엔드 ──
def _get_listings_db():
    if supabase_store.is_enabled():
        return None
    return auth_db.get_db()


def _close_db(conn):
    if conn is not None:
        conn.close()


def _current_user(conn):
    token = request.cookies.get(auth_db.SESSION_COOKIE_NAME) or ""
    if supabase_store.is_enabled():
        return supabase_store.get_session_user(token)
    return auth_db.get_session_user(conn, token)


def _require_active_user(conn):
    u = _current_user(conn)
    if not u:
        return None, (jsonify(ok=False, error="로그인이 필요합니다.", code="UNAUTH"), 401)
    if u["status"] != "active":
        msg = (
            "관리자 승인 대기 중입니다. 승인 후 이용하실 수 있어요."
            if u["status"] == "pending"
            else "정지된 계정입니다. 관리자에게 문의해 주세요."
        )
        return None, (jsonify(ok=False, error=msg, code="FORBIDDEN", status=u["status"]), 403)
    return u, None


def _require_admin(conn):
    u, err = _require_active_user(conn)
    if err:
        return None, err
    if u["role"] != "admin":
        return None, (jsonify(ok=False, error="관리자 권한이 필요합니다.", code="FORBIDDEN"), 403)
    return u, None


def _set_session_cookie(resp, token: str):
    is_https = (
        request.headers.get("X-Forwarded-Proto", "").lower() == "https"
        or request.is_secure
    )
    resp.set_cookie(
        auth_db.SESSION_COOKIE_NAME,
        token,
        max_age=auth_db.SESSION_TTL_SEC,
        httponly=True,
        samesite="Lax",
        secure=is_https,
        path="/",
    )
    return resp


def _public_base_url() -> str:
    proto = (request.headers.get("X-Forwarded-Proto") or request.scheme or "http").split(",")[0].strip()
    host = (request.headers.get("X-Forwarded-Host") or request.host or "").split(",")[0].strip()
    return f"{proto}://{host}"


def _read_office_settings(conn, user_row=None):
    if user_row is not None:
        return auth_db.user_office_settings(user_row)
    rows = conn.execute("SELECT k, v FROM office_settings").fetchall()
    return {r["k"]: (r["v"] or "") for r in rows}


def _clean_float(val, default=0.0):
    try:
        s = str(val or "").replace(",", "").strip()
        return float(s) if s else default
    except Exception:
        return default


def _clean_int(val, default=0):
    try:
        s = str(val or "").replace(",", "").strip()
        return int(round(float(s))) if s else default
    except Exception:
        return default


def _clean_coord(val):
    try:
        s = str(val or "").strip()
        if not s:
            return None
        v = float(s)
        return round(v, 6) if -180 <= v <= 180 else None
    except Exception:
        return None


def _now_iso():
    return time.strftime("%Y-%m-%d %H:%M:%S")


def _row_to_listing(r):
    return {k: r[k] for k in r.keys()}


@app.get("/manager")
@app.get("/manager.html")
def serve_manager():
    return send_from_directory(BASE_DIR, "manager.html")


@app.get("/admin")
@app.get("/admin.html")
def serve_admin():
    return send_from_directory(BASE_DIR, "admin.html")


# ── 인증 API (이메일 + 카카오/구글/네이버 OAuth) ────────────────────────────────
import hashlib as _ev_hashlib
import hmac as _ev_hmac
import secrets as _ev_secrets
import smtplib as _ev_smtplib
import ssl as _ev_ssl
import threading as _ev_threading
from email.message import EmailMessage as _EvEmailMessage

_EV_LOCK = _ev_threading.Lock()
_EV_CODES = {}   # email -> {"code_hash": str, "expires_at": float, "sent_at": float, "attempts": int}
_EV_TOKENS = {}  # token -> {"email": str, "expires_at": float}
_EV_TTL_SEC = 600
_EV_TOKEN_TTL_SEC = 1800
_EV_COOLDOWN_SEC = 45
_EV_EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")


def _ev_smtp_config():
    user = (os.environ.get("SMTP_USER") or "").strip()
    pw = (os.environ.get("SMTP_PASS") or "").strip().replace(" ", "")
    host = (os.environ.get("SMTP_HOST") or "smtp.gmail.com").strip()
    try:
        port = int((os.environ.get("SMTP_PORT") or "465").strip())
    except Exception:
        port = 465
    sender = (os.environ.get("SMTP_FROM") or user).strip()
    enabled = bool(user and pw and host)
    return {"enabled": enabled, "host": host, "port": port, "user": user, "pass": pw, "from": sender}


def _ev_hash(email: str, code: str) -> str:
    salt = os.environ.get("SESSION_SECRET") or os.environ.get("SMTP_PASS") or "bibi-ev-salt"
    return _ev_hashlib.sha256(f"{salt}:{email}:{code}".encode("utf-8")).hexdigest()


def _ev_send_mail(to_email: str, code: str):
    cfg = _ev_smtp_config()
    if not cfg["enabled"]:
        return False, "이메일 발송 서버(SMTP)가 아직 설정되지 않았습니다."
    msg = _EvEmailMessage()
    msg["Subject"] = f"[비비맵] 이메일 인증번호 {code}"
    msg["From"] = f"비비맵 매물관리 <{cfg['from']}>"
    msg["To"] = to_email
    plain = (
        f"비비맵 - 매물관리 회원가입 이메일 인증번호입니다.\n\n"
        f"인증번호: {code}\n"
        f"유효시간: 10분\n\n"
        f"본인이 요청하지 않았다면 이 메일을 무시하셔도 됩니다."
    )
    html = (
        f"<div style='font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;'>"
        f"<h2 style='margin:0 0 8px;color:#0f172a;font-size:18px;'>비비맵 - 매물관리 이메일 인증</h2>"
        f"<p style='color:#475569;font-size:14px;line-height:1.6;margin:0 0 18px;'>회원가입을 계속하려면 아래 6자리 인증번호를 입력해 주세요.</p>"
        f"<div style='background:#f1f5f9;border-radius:10px;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#1d4ed8;'>{code}</div>"
        f"<p style='color:#64748b;font-size:12px;margin:16px 0 0;'>유효시간은 <b>10분</b>입니다. 본인이 요청하지 않았다면 이 메일을 무시해 주세요.</p>"
        f"</div>"
    )
    msg.set_content(plain)
    msg.add_alternative(html, subtype="html")
    try:
        if cfg["port"] == 465:
            ctx = _ev_ssl.create_default_context()
            with _ev_smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15, context=ctx) as s:
                s.login(cfg["user"], cfg["pass"])
                s.send_message(msg)
        else:
            with _ev_smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as s:
                s.ehlo()
                s.starttls(context=_ev_ssl.create_default_context())
                s.ehlo()
                s.login(cfg["user"], cfg["pass"])
                s.send_message(msg)
        return True, ""
    except Exception as e:
        return False, f"메일 발송 실패: {type(e).__name__}"


@app.get("/api/auth/providers")
def auth_providers():
    cfg = auth_db.oauth_providers_config()
    smtp = _ev_smtp_config()
    out = dict(
        ok=True,
        db_mode="supabase" if supabase_store.is_enabled() else "sqlite",
        providers={
            k: {"enabled": bool(v["enabled"])} for k, v in cfg.items()
        },
        email_verify_enabled=bool(smtp["enabled"]),
        auto_approve=auth_db.AUTO_APPROVE,
    )
    if (request.args.get("diag") or "").strip() == "1":
        out["supabase_diag"] = supabase_store.diagnose()
    return jsonify(**out)


@app.post("/api/auth/send_email_code")
def auth_send_email_code():
    b = request.get_json(silent=True) or {}
    email = (b.get("email") or "").strip().lower()
    if not _EV_EMAIL_RE.match(email) or ".." in email:
        return jsonify(ok=False, error="올바른 이메일 주소를 입력해 주세요."), 400
    smtp = _ev_smtp_config()
    if not smtp["enabled"]:
        return jsonify(ok=False, error="이메일 인증 발송 설정이 아직 완료되지 않았습니다."), 503
    now = time.time()
    with _EV_LOCK:
        # 만료 항목 정리
        for k in [k for k, v in _EV_CODES.items() if v["expires_at"] < now]:
            _EV_CODES.pop(k, None)
        prev = _EV_CODES.get(email)
        if prev and (now - prev["sent_at"]) < _EV_COOLDOWN_SEC:
            wait = int(_EV_COOLDOWN_SEC - (now - prev["sent_at"])) + 1
            return jsonify(ok=False, error=f"잠시 후 다시 시도해 주세요. ({wait}초 후 재발송 가능)"), 429
    code = f"{_ev_secrets.randbelow(1000000):06d}"
    ok, err = _ev_send_mail(email, code)
    if not ok:
        return jsonify(ok=False, error=err), 502
    with _EV_LOCK:
        _EV_CODES[email] = {
            "code_hash": _ev_hash(email, code),
            "expires_at": now + _EV_TTL_SEC,
            "sent_at": now,
            "attempts": 0,
        }
    return jsonify(ok=True, expires_in=_EV_TTL_SEC, cooldown=_EV_COOLDOWN_SEC)


@app.post("/api/auth/verify_email_code")
def auth_verify_email_code():
    b = request.get_json(silent=True) or {}
    email = (b.get("email") or "").strip().lower()
    code = re.sub(r"\D", "", (b.get("code") or "").strip())
    if not _EV_EMAIL_RE.match(email) or ".." in email:
        return jsonify(ok=False, error="올바른 이메일 주소를 입력해 주세요."), 400
    if len(code) != 6:
        return jsonify(ok=False, error="6자리 인증번호를 입력해 주세요."), 400
    now = time.time()
    with _EV_LOCK:
        rec = _EV_CODES.get(email)
        if not rec or rec["expires_at"] < now:
            _EV_CODES.pop(email, None)
            return jsonify(ok=False, error="인증번호가 만료되었거나 발송 내역이 없습니다."), 400
        rec["attempts"] += 1
        if rec["attempts"] > 8:
            _EV_CODES.pop(email, None)
            return jsonify(ok=False, error="시도 횟수를 초과했습니다. 인증번호를 다시 받아 주세요."), 429
        if not _ev_hmac.compare_digest(rec["code_hash"], _ev_hash(email, code)):
            return jsonify(ok=False, error="인증번호가 일치하지 않습니다."), 400
        _EV_CODES.pop(email, None)
        token = _ev_secrets.token_urlsafe(24)
        _EV_TOKENS[token] = {"email": email, "expires_at": now + _EV_TOKEN_TTL_SEC}
    return jsonify(ok=True, verified_token=token, email=email)


@app.get("/api/auth/me")
def auth_me():
    conn = _get_listings_db()
    try:
        u = _current_user(conn)
        has_admin = supabase_store.has_any_admin() if supabase_store.is_enabled() else auth_db.has_any_admin(conn)
        if not u:
            return jsonify(ok=True, logged_in=False, user=None, has_admin=has_admin)
        return jsonify(
            ok=True,
            logged_in=True,
            user=auth_db.public_user(u),
            has_admin=has_admin,
        )
    finally:
        _close_db(conn)


@app.post("/api/auth/register")
def auth_register():
    b = request.get_json(silent=True) or {}
    email = (b.get("email") or "").strip().lower()
    if _ev_smtp_config()["enabled"]:
        vtok = (b.get("email_verify_token") or "").strip()
        now = time.time()
        with _EV_LOCK:
            for k in [k for k, v in _EV_TOKENS.items() if v["expires_at"] < now]:
                _EV_TOKENS.pop(k, None)
            trec = _EV_TOKENS.get(vtok)
            if not trec or trec["email"] != email:
                return jsonify(ok=False, error="이메일 인증을 먼저 완료해 주세요."), 400
            _EV_TOKENS.pop(vtok, None)
    conn = _get_listings_db()
    try:
        if supabase_store.is_enabled():
            user, err = supabase_store.register_email_user(
                b.get("email") or "",
                b.get("password") or "",
                b.get("name") or "",
                b.get("office_name") or "",
            )
            if err:
                return jsonify(ok=False, error=err), 400
            token = supabase_store.create_session(user["id"])
        else:
            user, err = auth_db.register_email_user(
                conn,
                b.get("email") or "",
                b.get("password") or "",
                b.get("name") or "",
                b.get("office_name") or "",
            )
            if err:
                return jsonify(ok=False, error=err), 400
            token = auth_db.create_session(conn, user["id"])
        resp = make_response(jsonify(ok=True, user=auth_db.public_user(user)), 201)
        return _set_session_cookie(resp, token)
    finally:
        _close_db(conn)


@app.post("/api/auth/login")
def auth_login():
    b = request.get_json(silent=True) or {}
    conn = _get_listings_db()
    try:
        if supabase_store.is_enabled():
            user, err = supabase_store.verify_email_login(
                b.get("email") or "", b.get("password") or ""
            )
            if err:
                return jsonify(ok=False, error=err), 401
            token = supabase_store.create_session(user["id"])
        else:
            user, err = auth_db.verify_email_login(
                conn, b.get("email") or "", b.get("password") or ""
            )
            if err:
                return jsonify(ok=False, error=err), 401
            token = auth_db.create_session(conn, user["id"])
        resp = make_response(jsonify(ok=True, user=auth_db.public_user(user)))
        return _set_session_cookie(resp, token)
    finally:
        _close_db(conn)


@app.post("/api/auth/logout")
def auth_logout():
    conn = _get_listings_db()
    try:
        token = request.cookies.get(auth_db.SESSION_COOKIE_NAME) or ""
        if supabase_store.is_enabled():
            supabase_store.revoke_session(token)
        else:
            auth_db.revoke_session(conn, token)
        resp = make_response(jsonify(ok=True))
        resp.delete_cookie(auth_db.SESSION_COOKIE_NAME, path="/")
        return resp
    finally:
        _close_db(conn)


@app.post("/api/auth/change_password")
def auth_change_password():
    b = request.get_json(silent=True) or {}
    cur_pw = str(b.get("current_password") or "")
    new_pw = str(b.get("new_password") or "")
    if len(new_pw) < 6:
        return jsonify(ok=False, error="새 비밀번호는 6자 이상으로 입력해 주세요."), 400
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        pw_hash = u["password_hash"] if isinstance(u, dict) else (u["password_hash"] if "password_hash" in u.keys() else "")
        if not pw_hash:
            return jsonify(ok=False, error="소셜 로그인 전용 계정은 비밀번호를 변경할 수 없어요."), 400
        from werkzeug.security import check_password_hash, generate_password_hash
        if not check_password_hash(pw_hash, cur_pw):
            return jsonify(ok=False, error="현재 비밀번호가 올바르지 않습니다."), 400
        new_hash = generate_password_hash(new_pw)
        if supabase_store.is_enabled():
            supabase_store.update_user_fields(u["id"], {"password_hash": new_hash})
        else:
            conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_hash, u["id"]))
            conn.commit()
        return jsonify(ok=True, message="비밀번호를 변경했어요.")
    finally:
        _close_db(conn)


@app.get("/api/auth/oauth/<provider>")
def auth_oauth_start(provider: str):
    p = (provider or "").strip().lower()
    cfg = auth_db.oauth_providers_config().get(p)
    if not cfg or not cfg["enabled"]:
        msg = urllib.parse.quote(f"{p} 로그인이 아직 설정되지 않았습니다. 관리자가 OAuth 키를 연결하면 활성화됩니다.")
        return redirect(f"/manager?auth_error={msg}")
    conn = _get_listings_db()
    try:
        state = supabase_store.make_oauth_state(p) if supabase_store.is_enabled() else auth_db.make_oauth_state(conn, p)
        redirect_uri = f"{_public_base_url()}/api/auth/oauth/{p}/callback"
        url = auth_db.build_oauth_authorize_url(p, cfg, redirect_uri, state)
        return redirect(url)
    finally:
        _close_db(conn)


@app.get("/api/auth/oauth/<provider>/callback")
def auth_oauth_callback(provider: str):
    p = (provider or "").strip().lower()
    code = (request.args.get("code") or "").strip()
    state = (request.args.get("state") or "").strip()
    if not code:
        return redirect("/manager?auth_error=" + urllib.parse.quote("인증 코드가 없습니다."))
    cfg = auth_db.oauth_providers_config().get(p)
    if not cfg or not cfg["enabled"]:
        return redirect("/manager?auth_error=" + urllib.parse.quote("비활성화된 로그인 방식입니다."))
    conn = _get_listings_db()
    try:
        ok_state = supabase_store.consume_oauth_state(state, p) if supabase_store.is_enabled() else auth_db.consume_oauth_state(conn, state, p)
        if not ok_state:
            return redirect("/manager?auth_error=" + urllib.parse.quote("인증 상태가 만료되었습니다. 다시 시도해 주세요."))
        redirect_uri = f"{_public_base_url()}/api/auth/oauth/{p}/callback"
        prof = auth_db.fetch_oauth_profile(p, cfg, code, redirect_uri, state)
        if supabase_store.is_enabled():
            user = supabase_store.upsert_oauth_user(
                p,
                prof["provider_id"],
                prof.get("email") or "",
                prof.get("name") or "",
                prof.get("avatar_url") or "",
                prof.get("phone") or "",
            )
            token = supabase_store.create_session(user["id"])
        else:
            user = auth_db.upsert_oauth_user(
                conn,
                p,
                prof["provider_id"],
                prof.get("email") or "",
                prof.get("name") or "",
                prof.get("avatar_url") or "",
                prof.get("phone") or "",
            )
            token = auth_db.create_session(conn, user["id"])
        resp = make_response(redirect("/manager"))
        return _set_session_cookie(resp, token)
    except Exception as exc:
        return redirect("/manager?auth_error=" + urllib.parse.quote(f"소셜 로그인 실패: {exc}"))
    finally:
        _close_db(conn)


@app.put("/api/manager/profile")
def manager_update_profile():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        b = request.get_json(silent=True) or {}
        fields = ("name", "office_name", "broker_name", "reg_no", "office_addr", "office_phone", "bio")
        updates = {k: str(b.get(k) if k in b else (u[k] or "")).strip() for k in fields}
        updates["name"] = updates["name"] or u["name"]
        if supabase_store.is_enabled():
            row = supabase_store.update_user_fields(u["id"], updates)
        else:
            conn.execute(
                """
                UPDATE users SET
                    name=?, office_name=?, broker_name=?, reg_no=?,
                    office_addr=?, office_phone=?, bio=?
                WHERE id=?
                """,
                (
                    updates["name"], updates["office_name"], updates["broker_name"],
                    updates["reg_no"], updates["office_addr"], updates["office_phone"],
                    updates["bio"], u["id"],
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (u["id"],)).fetchone()
        return jsonify(ok=True, user=auth_db.public_user(row), settings=auth_db.user_office_settings(row))
    finally:
        _close_db(conn)


@app.post("/api/manager/profile/image")
def manager_upload_profile_image():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        kind = (request.form.get("kind") or "").strip().lower()
        col_map = {"profile": "profile_img", "card": "card_img", "office": "office_img"}
        col = col_map.get(kind)
        if not col:
            return jsonify(ok=False, error="이미지 종류(profile/card/office)가 필요합니다."), 400
        f = request.files.get("file")
        if not f:
            return jsonify(ok=False, error="업로드할 이미지 파일이 없습니다."), 400
        raw = f.read()
        if len(raw) > 5 * 1024 * 1024:
            return jsonify(ok=False, error="이미지는 5MB 이하만 업로드할 수 있습니다."), 400
        max_side = 512 if kind == "profile" else 1000
        try:
            data_url = auth_db.process_image_to_data_url(raw, max_side=max_side)
        except Exception:
            return jsonify(ok=False, error="지원하지 않는 이미지 파일입니다."), 400
        if supabase_store.is_enabled():
            row = supabase_store.update_user_fields(u["id"], {col: data_url})
        else:
            conn.execute(f"UPDATE users SET {col} = ? WHERE id = ?", (data_url, u["id"]))
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (u["id"],)).fetchone()
        return jsonify(ok=True, kind=kind, url=data_url, user=auth_db.public_user(row))
    finally:
        _close_db(conn)


@app.delete("/api/manager/profile/image/<kind>")
def manager_delete_profile_image(kind: str):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        col_map = {"profile": "profile_img", "card": "card_img", "office": "office_img"}
        col = col_map.get((kind or "").strip().lower())
        if not col:
            return jsonify(ok=False, error="잘못된 이미지 종류입니다."), 400
        if supabase_store.is_enabled():
            row = supabase_store.update_user_fields(u["id"], {col: ""})
        else:
            conn.execute(f"UPDATE users SET {col} = '' WHERE id = ?", (u["id"],))
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (u["id"],)).fetchone()
        return jsonify(ok=True, user=auth_db.public_user(row))
    finally:
        _close_db(conn)


# ── 관리자 API (/admin) ───────────────────────────────────────────────────────
@app.get("/api/admin/overview")
def admin_overview():
    conn = _get_listings_db()
    try:
        admin, err = _require_admin(conn)
        if err:
            return err
        if supabase_store.is_enabled():
            user_list = supabase_store.list_users_with_counts()
            total_listings = len(supabase_store.list_listings(None))
        else:
            users = conn.execute(
                """
                SELECT u.*,
                       (SELECT COUNT(*) FROM listings l WHERE l.owner_user_id = u.id) AS listing_count
                FROM users u
                ORDER BY CASE u.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, u.id DESC
                """
            ).fetchall()
            user_list = []
            for r in users:
                d = auth_db.public_user(r)
                d["listing_count"] = r["listing_count"]
                user_list.append(d)
            total_listings = conn.execute("SELECT COUNT(*) FROM listings").fetchone()[0]
        stats = {
            "total_users": len(user_list),
            "pending_users": sum(1 for x in user_list if x["status"] == "pending"),
            "active_users": sum(1 for x in user_list if x["status"] == "active"),
            "suspended_users": sum(1 for x in user_list if x["status"] == "suspended"),
            "total_listings": total_listings,
        }
        return jsonify(ok=True, admin=auth_db.public_user(admin), stats=stats, users=user_list)
    finally:
        _close_db(conn)


@app.patch("/api/admin/users/<int:uid>")
def admin_update_user(uid: int):
    conn = _get_listings_db()
    try:
        admin, err = _require_admin(conn)
        if err:
            return err
        target = supabase_store.get_user(uid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        if not target:
            return jsonify(ok=False, error="사용자를 찾을 수 없습니다."), 404
        b = request.get_json(silent=True) or {}
        new_status = str(b.get("status") or target["status"]).strip().lower()
        new_role = str(b.get("role") or target["role"]).strip().lower()
        if new_status not in ("pending", "active", "suspended"):
            return jsonify(ok=False, error="유효하지 않은 상태값입니다."), 400
        if new_role not in ("broker", "admin"):
            return jsonify(ok=False, error="유효하지 않은 권한값입니다."), 400
        if uid == admin["id"] and (new_status != "active" or new_role != "admin"):
            return jsonify(ok=False, error="본인 관리자 계정은 정지하거나 권한을 해제할 수 없습니다."), 400
        if supabase_store.is_enabled():
            updated = supabase_store.update_user_fields(uid, {"status": new_status, "role": new_role})
            if new_status == "suspended":
                supabase_store.revoke_user_sessions(uid)
        else:
            conn.execute("UPDATE users SET status = ?, role = ? WHERE id = ?", (new_status, new_role, uid))
            conn.commit()
            if new_status == "suspended":
                auth_db.revoke_user_sessions(conn, uid)
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        return jsonify(ok=True, user=auth_db.public_user(updated))
    finally:
        _close_db(conn)


@app.delete("/api/admin/users/<int:uid>")
def admin_delete_user(uid: int):
    conn = _get_listings_db()
    try:
        admin, err = _require_admin(conn)
        if err:
            return err
        if uid == admin["id"]:
            return jsonify(ok=False, error="본인 관리자 계정은 삭제할 수 없습니다."), 400
        target = supabase_store.get_user(uid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        if not target:
            return jsonify(ok=False, error="사용자를 찾을 수 없습니다."), 404
        if supabase_store.is_enabled():
            cnt = supabase_store.count_user_listings(uid)
            if cnt > 0:
                return jsonify(ok=False, error=f"등록된 매물이 {cnt}건 있어 삭제할 수 없습니다. 정지 처리를 이용해 주세요."), 400
            supabase_store.delete_user(uid)
        else:
            row = conn.execute("SELECT COUNT(*) AS c FROM listings WHERE owner_user_id = ?", (uid,)).fetchone()
            cnt = int(row["c"] if row else 0)
            if cnt > 0:
                return jsonify(ok=False, error=f"등록된 매물이 {cnt}건 있어 삭제할 수 없습니다. 정지 처리를 이용해 주세요."), 400
            auth_db.revoke_user_sessions(conn, uid)
            conn.execute("DELETE FROM users WHERE id = ?", (uid,))
            conn.commit()
        return jsonify(ok=True, deleted_id=uid)
    finally:
        _close_db(conn)


@app.get("/api/admin/listings")
def admin_list_all_listings():
    conn = _get_listings_db()
    try:
        _, err = _require_admin(conn)
        if err:
            return err
        if supabase_store.is_enabled():
            return jsonify(ok=True, listings=supabase_store.list_all_listings_admin())
        rows = conn.execute(
            """
            SELECT l.*, u.name AS owner_name, u.office_name AS owner_office, u.email AS owner_email
            FROM listings l
            LEFT JOIN users u ON u.id = l.owner_user_id
            ORDER BY l.updated_at DESC, l.id DESC
            """
        ).fetchall()
        return jsonify(ok=True, listings=[_row_to_listing(r) for r in rows])
    finally:
        _close_db(conn)


@app.get("/api/broker_index_status")
def api_broker_index_status():
    import broker_index
    if request.args.get("kick") == "1":
        broker_index.ensure_sync(force=False)
    st = broker_index.status()
    st["has_key"] = bool((os.environ.get("DATA_GO_KR_KEY") or "").strip())
    return jsonify({"ok": True, **st})


def _live_broker_query(api_key: str, params_extra: dict) -> list[dict]:
    import broker_index
    params = {
        "serviceKey": api_key,
        "type": "json",
        "numOfRows": 15,
        "pageNo": 1,
        **params_extra,
    }
    r = requests.get(
        "https://api.data.go.kr/openapi/tn_pubr_public_med_office_api",
        params=params,
        timeout=10,
    )
    data = r.json() if r.text.lstrip().startswith("{") else {}
    if not r.ok or data.get("OpenAPI_ServiceResponse"):
        return []
    resp = data.get("response") if isinstance(data.get("response"), dict) else data
    hdr = resp.get("header") or {}
    if hdr.get("resultCode") not in ("00", "0", None, ""):
        return []
    body = resp.get("body") or {}
    raw_items = body.get("items") or []
    if isinstance(raw_items, dict):
        raw_items = raw_items.get("item") or []
    if isinstance(raw_items, dict):
        raw_items = [raw_items]
    return [broker_index.format_api_item(f) for f in raw_items if isinstance(f, dict)]


@app.get("/api/broker_suggest")
def api_broker_suggest():
    """Fast partial-match autocomplete across office_name, broker_name(개공), reg_no, and agent names."""
    import broker_index
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify({"ok": True, "items": [], "index": broker_index.status()})
    items = broker_index.search(q, limit=15, include_agents=False)
    st = broker_index.status()
    return jsonify({"ok": True, "items": items, "source": "vworld" if items else "empty", "index": st})


@app.get("/api/broker_search")
def api_broker_search():
    """공인중개사 사무소 + 개공/소공/보조원 검색 (브이월드 전국 105,740개 사무소 + 177,976명 종사자)"""
    import re
    import broker_index
    q = (request.args.get("q") or "").strip()
    live_only = request.args.get("live") == "1"
    if not q:
        return jsonify({"ok": False, "error": "검색어(사무소명, 대표자명, 소공·보조원명, 등록번호)를 입력해 주세요."}), 400
    try:
        is_reg = bool(re.search(r"\d{4,}-\d{2,}-\d{2,}", q) or re.match(r"^[가-힣A-Za-z]?\d{3,}-\d{2,}", q))
        if is_reg:
            one = broker_index.get_office(q)
            if one:
                return jsonify({"ok": True, "items": [one], "source": "vworld", "index": broker_index.status()})

        if not live_only:
            idx_items = broker_index.search(q, limit=20, include_agents=True)
            if idx_items:
                return jsonify({"ok": True, "items": idx_items, "source": "vworld", "index": broker_index.status()})
        else:
            # live=1이라도 브이월드 DB에 등록번호가 있으면 개별 구성원(agents) 포함해 우선 반환
            idx_items = broker_index.search(q, limit=10, include_agents=True)
            if idx_items:
                return jsonify({"ok": True, "items": idx_items, "source": "vworld", "index": broker_index.status()})

        # Fallback: data.go.kr live API (신규 개설 사무소 대비)
        api_key = (os.environ.get("DATA_GO_KR_KEY") or "").strip()
        if not api_key:
            return jsonify({"ok": True, "items": [], "source": "vworld", "index": broker_index.status()})
        if is_reg:
            items = _live_broker_query(api_key, {"estblRegNo": q})
        else:
            items = _live_broker_query(api_key, {"medOfficeNm": q})
            if not items:
                items = _live_broker_query(api_key, {"rprsvNm": q})
        return jsonify({"ok": True, "items": items, "source": "live", "index": broker_index.status()})
    except Exception as e:
        return jsonify({"ok": False, "error": f"사무소 조회 중 오류: {e}", "items": []}), 200


@app.get("/api/quick_parcel")
def quick_parcel():
    """Fast geocode (or reverse lat/lng) + VWorld parcel boundary lookup (no heavy /api/lookup)."""
    q = (request.args.get("q") or "").strip()
    lat_arg = request.args.get("lat")
    lng_arg = request.args.get("lng")
    g = None
    if lat_arg and lng_arg:
        try:
            lat, lng = float(lat_arg), float(lng_arg)
            addr = q
            src = "click"
        except Exception:
            return jsonify(ok=False, error="좌표 형식이 올바르지 않습니다."), 400
    else:
        if not q:
            return jsonify(ok=False, error="주소를 입력해 주세요."), 400
        g = _maps_geocode_kr(q)
        if not g:
            return jsonify(ok=False, error="좌표를 찾지 못했습니다. 지번이나 도로명을 정확히 입력해 주세요.")
        lat, lng = float(g["lat"]), float(g["lng"])
        addr = (g.get("address") or q).strip()
        src = g.get("source") or ""
    pnu = ""
    jibun = ""
    polygons = []
    key = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if key:
        domain = (
            os.environ.get("VWORLD_DOMAIN")
            or (request.host_url or "").rstrip("/")
            or "https://port-0-bibi-map-web-my178dkee9a4d1e2.sel3.cloudtype.app"
        ).strip()
        if domain.startswith("http://") and ".cloudtype.app" in domain:
            domain = "https://" + domain[len("http://"):]
        try:
            r = requests.get(
                "https://api.vworld.kr/req/data",
                params={
                    "service": "data",
                    "request": "GetFeature",
                    "data": "LP_PA_CBND_BUBUN",
                    "key": key,
                    "domain": domain,
                    "geomFilter": f"POINT({lng} {lat})",
                    "crs": "EPSG:4326",
                    "format": "json",
                    "geometry": "true",
                    "attribute": "true",
                    "size": "5",
                },
                headers={"Referer": domain + "/", "User-Agent": "Mozilla/5.0"},
                timeout=8,
            )
            if r.status_code == 200:
                d = r.json()
                resp_obj = d.get("response") if isinstance(d, dict) else None
                if (resp_obj or {}).get("status") == "OK":
                    feats = (((resp_obj.get("result") or {}).get("featureCollection") or {}).get("features")) or []
                    if feats:
                        feat = feats[0]
                        props = feat.get("properties") or {}
                        pnu = str(props.get("pnu") or "")
                        jibun = str(props.get("jibun") or "")
                        addr = str(props.get("addr") or addr)
                        polygons = _geojson_polygons_to_latlng(feat.get("geometry"))
        except Exception:
            pass
    return jsonify(ok=True, address=addr, lat=lat, lng=lng, pnu=pnu, jibun=jibun, polygons=polygons, source=src)


@app.get("/api/manager/geocode")
def manager_geocode():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify(ok=False, error="주소를 입력해 주세요."), 400
    g = _maps_geocode_kr(q)
    if not g:
        return jsonify(ok=False, error="좌표를 찾지 못했습니다. 지번이나 도로명을 정확히 입력해 주세요.")
    return jsonify(ok=True, address=g.get("address") or q, lat=g["lat"], lng=g["lng"], source=g.get("source") or "")


@app.get("/api/manager/settings")
def manager_get_settings():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        return jsonify(ok=True, settings=_read_office_settings(conn, u))
    finally:
        conn.close()


@app.put("/api/manager/settings")
def manager_put_settings():
    body = request.get_json(silent=True) or {}
    allowed = ("office_name", "broker_name", "reg_no", "office_addr", "office_phone")
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        vals = {k: str(body.get(k) if k in body else (u[k] or "")).strip() for k in allowed}
        if supabase_store.is_enabled():
            row = supabase_store.update_user_fields(u["id"], vals)
        else:
            conn.execute(
                "UPDATE users SET office_name=?, broker_name=?, reg_no=?, office_addr=?, office_phone=? WHERE id=?",
                (vals["office_name"], vals["broker_name"], vals["reg_no"], vals["office_addr"], vals["office_phone"], u["id"]),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (u["id"],)).fetchone()
        return jsonify(ok=True, settings=_read_office_settings(conn, row))
    finally:
        _close_db(conn)


@app.get("/api/manager/listings")
def manager_list_listings():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        scope = (request.args.get("scope") or "").strip().lower()
        if supabase_store.is_enabled():
            items = supabase_store.list_listings(None if (u["role"] == "admin" and scope == "all") else u["id"])
            return jsonify(
                ok=True,
                listings=items,
                settings=_read_office_settings(conn, u),
                user=auth_db.public_user(u),
                db_mode="supabase",
                db_path="Supabase Postgres (Seoul)",
            )
        if u["role"] == "admin" and scope == "all":
            rows = conn.execute("SELECT * FROM listings ORDER BY updated_at DESC, id DESC").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM listings WHERE owner_user_id = ? ORDER BY updated_at DESC, id DESC",
                (u["id"],),
            ).fetchall()
        return jsonify(
            ok=True,
            listings=[_row_to_listing(r) for r in rows],
            settings=_read_office_settings(conn, u),
            user=auth_db.public_user(u),
            db_mode="sqlite_backup",
            db_path=os.path.basename(auth_db.LISTINGS_DB_PATH),
        )
    finally:
        _close_db(conn)


@app.post("/api/manager/listings")
def manager_create_listing():
    b = request.get_json(silent=True) or {}
    addr = str(b.get("address") or "").strip()
    title = str(b.get("title") or "").strip() or addr or "새 매물"
    lat = _clean_coord(b.get("lat"))
    lng = _clean_coord(b.get("lng"))
    if (lat is None or lng is None) and addr:
        g = _maps_geocode_kr(addr)
        if g:
            lat, lng = g["lat"], g["lng"]
            if not b.get("road_address") and g.get("address"):
                b["road_address"] = g["address"]
    now = _now_iso()
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        payload = {
            "owner_user_id": u["id"],
            "title": title,
            "deal_type": str(b.get("deal_type") or "매매").strip(),
            "prop_type": str(b.get("prop_type") or "상가").strip(),
            "status": str(b.get("status") or "접수").strip(),
            "address": addr,
            "road_address": str(b.get("road_address") or "").strip(),
            "lat": lat,
            "lng": lng,
            "price_man": _clean_int(b.get("price_man")),
            "rent_man": _clean_int(b.get("rent_man")),
            "mgmt_fee_man": _clean_float(b.get("mgmt_fee_man")),
            "area_exclusive_sqm": _clean_float(b.get("area_exclusive_sqm")),
            "area_supply_sqm": _clean_float(b.get("area_supply_sqm")),
            "area_land_sqm": _clean_float(b.get("area_land_sqm")),
            "floor": str(b.get("floor") or "").strip(),
            "total_floor": str(b.get("total_floor") or "").strip(),
            "rooms": str(b.get("rooms") or "").strip(),
            "direction": str(b.get("direction") or "").strip(),
            "parking": str(b.get("parking") or "").strip(),
            "approval_date": str(b.get("approval_date") or "").strip(),
            "features": str(b.get("features") or "").strip(),
            "private_memo": str(b.get("private_memo") or "").strip(),
            "extra_json": json.dumps(b.get("extra_json"), ensure_ascii=False) if isinstance(b.get("extra_json"), dict) else (str(b.get("extra_json") or "{}")),
            "created_at": now,
            "updated_at": now,
        }
        if supabase_store.is_enabled():
            created = supabase_store.create_listing(payload)
            return jsonify(ok=True, listing=created), 201
        cols = list(payload.keys())
        cur = conn.execute(
            f"INSERT INTO listings ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})",
            tuple(payload[c] for c in cols),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (cur.lastrowid,)).fetchone()
        return jsonify(ok=True, listing=_row_to_listing(row)), 201
    finally:
        _close_db(conn)


@app.put("/api/manager/listings/<int:lid>")
def manager_update_listing(lid: int):
    b = request.get_json(silent=True) or {}
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물만 수정할 수 있습니다."), 403
        old_status = str(old["status"] or "").strip()
        new_status = str(b.get("status") if "status" in b else old_status).strip()
        if old_status == "거래완료":
            return jsonify(ok=False, error="거래완료된 매물은 수정할 수 없습니다."), 403
        if old_status == "계약진행":
            if new_status == "거래완료":
                patch_done = {"status": "거래완료", "updated_at": _now_iso()}
                if supabase_store.is_enabled():
                    updated = supabase_store.update_listing(lid, patch_done)
                    return jsonify(ok=True, listing=updated)
                conn.execute("UPDATE listings SET status=?, updated_at=? WHERE id=?", ("거래완료", _now_iso(), lid))
                conn.commit()
                row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
                return jsonify(ok=True, listing=_row_to_listing(row))
            if new_status == "광고중":
                # 계약 해지(광고중 복귀): 잠금 해제 + 상태 이력 메모 기록
                try:
                    old_ex_raw = old["extra_json"] if "extra_json" in old.keys() else "{}"
                except Exception:
                    old_ex_raw = "{}"
                if isinstance(old_ex_raw, dict):
                    old_ex = dict(old_ex_raw)
                else:
                    try:
                        old_ex = json.loads(old_ex_raw or "{}")
                        if not isinstance(old_ex, dict):
                            old_ex = {}
                    except Exception:
                        old_ex = {}
                if isinstance(b.get("extra_json"), dict):
                    old_ex.update(b["extra_json"])
                hist = old_ex.get("status_history")
                hist = list(hist) if isinstance(hist, list) else []
                hist.append({
                    "from": "계약진행", "to": "광고중", "action": "계약 해지(광고중 복귀)",
                    "reason": str(b.get("reason") or "계약 해지").strip()[:120],
                    "note": str(b.get("note") or "").strip()[:500],
                    "at": _now_iso(),
                })
                old_ex["status_history"] = hist
                patch_back = {
                    "status": "광고중",
                    "extra_json": json.dumps(old_ex, ensure_ascii=False),
                    "updated_at": _now_iso(),
                }
                if supabase_store.is_enabled():
                    updated = supabase_store.update_listing(lid, patch_back)
                    return jsonify(ok=True, listing=updated)
                conn.execute(
                    "UPDATE listings SET status=?, extra_json=?, updated_at=? WHERE id=?",
                    ("광고중", patch_back["extra_json"], patch_back["updated_at"], lid),
                )
                conn.commit()
                row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
                return jsonify(ok=True, listing=_row_to_listing(row))
            return jsonify(ok=False, error="계약진행 중인 매물은 수정할 수 없습니다. (거래완료 전환·계약 해지 후 광고중 복귀만 가능)"), 403
        addr = str(b.get("address") if "address" in b else old["address"]).strip()
        lat = _clean_coord(b.get("lat")) if "lat" in b else old["lat"]
        lng = _clean_coord(b.get("lng")) if "lng" in b else old["lng"]
        if addr and addr != old["address"] and (not b.get("lat") or not b.get("lng")):
            g = _maps_geocode_kr(addr)
            if g:
                lat, lng = g["lat"], g["lng"]
        patch = {
            "title": str(b.get("title") if "title" in b else old["title"]).strip() or addr or "매물",
            "deal_type": str(b.get("deal_type") if "deal_type" in b else old["deal_type"]).strip(),
            "prop_type": str(b.get("prop_type") if "prop_type" in b else old["prop_type"]).strip(),
            "status": str(b.get("status") if "status" in b else old["status"]).strip(),
            "address": addr,
            "road_address": str(b.get("road_address") if "road_address" in b else old["road_address"]).strip(),
            "lat": lat,
            "lng": lng,
            "price_man": _clean_int(b.get("price_man")) if "price_man" in b else old["price_man"],
            "rent_man": _clean_int(b.get("rent_man")) if "rent_man" in b else old["rent_man"],
            "mgmt_fee_man": _clean_float(b.get("mgmt_fee_man")) if "mgmt_fee_man" in b else old["mgmt_fee_man"],
            "area_exclusive_sqm": _clean_float(b.get("area_exclusive_sqm")) if "area_exclusive_sqm" in b else old["area_exclusive_sqm"],
            "area_supply_sqm": _clean_float(b.get("area_supply_sqm")) if "area_supply_sqm" in b else old["area_supply_sqm"],
            "area_land_sqm": _clean_float(b.get("area_land_sqm")) if "area_land_sqm" in b else old["area_land_sqm"],
            "floor": str(b.get("floor") if "floor" in b else old["floor"]).strip(),
            "total_floor": str(b.get("total_floor") if "total_floor" in b else old["total_floor"]).strip(),
            "rooms": str(b.get("rooms") if "rooms" in b else old["rooms"]).strip(),
            "direction": str(b.get("direction") if "direction" in b else old["direction"]).strip(),
            "parking": str(b.get("parking") if "parking" in b else old["parking"]).strip(),
            "approval_date": str(b.get("approval_date") if "approval_date" in b else old["approval_date"]).strip(),
            "features": str(b.get("features") if "features" in b else old["features"]).strip(),
            "private_memo": str(b.get("private_memo") if "private_memo" in b else old["private_memo"]).strip(),
            "extra_json": (
                json.dumps(b.get("extra_json"), ensure_ascii=False)
                if isinstance(b.get("extra_json"), dict)
                else str(b.get("extra_json") if "extra_json" in b else (old["extra_json"] if "extra_json" in old.keys() else "{}" if hasattr(old, "keys") else old.get("extra_json") or "{}"))
            ),
            "updated_at": _now_iso(),
        }
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, patch)
            return jsonify(ok=True, listing=updated)
        sets = ",".join(f"{k}=?" for k in patch.keys())
        conn.execute(f"UPDATE listings SET {sets} WHERE id=?", (*patch.values(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return jsonify(ok=True, listing=_row_to_listing(row))
    finally:
        _close_db(conn)


@app.delete("/api/manager/listings/<int:lid>")
def manager_delete_listing(lid: int):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT owner_user_id, status FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물만 삭제할 수 있습니다."), 403
        if str(old["status"] or "").strip() in ("계약진행", "거래완료"):
            return jsonify(ok=False, error="계약진행·거래완료된 매물은 삭제할 수 없습니다."), 403
        if supabase_store.is_enabled():
            supabase_store.delete_listing(lid)
        else:
            conn.execute("DELETE FROM listings WHERE id = ?", (lid,))
            conn.commit()
        return jsonify(ok=True, deleted_id=lid)
    finally:
        _close_db(conn)


# ─────────────────────────────────────────────────────────────
# 📄 매물 등기부등본 PDF 자동 분석 (인터넷등기소 등기사항증명서 PDF)
# ─────────────────────────────────────────────────────────────
REGISTRY_PDF_MAX_BYTES = 10 * 1024 * 1024

REG_CAUTION_PATTERNS = [
    ("가압류", r"가압류"),
    ("가처분", r"가처분"),
    ("경매", r"경매"),
    ("신탁", r"신탁"),
    ("예고등기", r"예고등기"),
    ("소유권이전청구권", r"소유권이전청구권"),
    ("가등기", r"가등기"),
    ("압류", r"압류"),
    ("등기명령", r"등기명령"),
]

REG_OTHER_RIGHT_TYPES = ["전세권", "임차권", "지상권", "지역권", "분묘기지권", "법정지상권", "유치권"]


def _pdf_extract_text_naive(raw: bytes) -> str:
    """pypdf·fitz가 모두 없을 때 쓰는 최소 순수 파이썬 PDF 텍스트 추출기(FlateDecode + ToUnicode CMap)."""
    import zlib
    chunks = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw, re.S):
        data = m.group(1)
        try:
            data = zlib.decompress(data)
        except Exception:
            pass
        chunks.append(data)
    cmap = {}
    code_bytes = 0
    for data in chunks:
        try:
            txt = data.decode("latin-1", "ignore")
        except Exception:
            continue
        if "beginbfchar" not in txt and "beginbfrange" not in txt:
            continue
        for blk in re.findall(r"beginbfchar(.*?)endbfchar", txt, re.S):
            for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
                try:
                    cmap[int(a, 16)] = bytes.fromhex(b).decode("utf-16-be", "ignore")
                    code_bytes = max(code_bytes, len(a) // 2)
                except Exception:
                    pass
        for blk in re.findall(r"beginbfrange(.*?)endbfrange", txt, re.S):
            for lo, hi, dst in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
                try:
                    a, b, d0 = int(lo, 16), int(hi, 16), int(dst, 16)
                    code_bytes = max(code_bytes, len(lo) // 2)
                    for k in range(a, min(b, a + 512) + 1):
                        cmap[k] = chr(d0 + (k - a))
                except Exception:
                    pass
    code_bytes = code_bytes or 2

    def decode_hex(hx: str) -> str:
        hx = re.sub(r"[^0-9A-Fa-f]", "", hx)
        if not hx:
            return ""
        if len(hx) % 2:
            hx += "0"
        if cmap:
            step = code_bytes * 2
            out = []
            for i in range(0, len(hx) - step + 1, step):
                code = int(hx[i:i + step], 16)
                out.append(cmap.get(code, ""))
            joined = "".join(out)
            if joined:
                return joined
        try:
            b = bytes.fromhex(hx)
            if b.startswith(b"\xfe\xff"):
                return b[2:].decode("utf-16-be", "ignore")
            if len(b) % 2 == 0 and b and b[0] == 0:
                return b.decode("utf-16-be", "ignore")
            return b.decode("utf-8", "ignore")
        except Exception:
            return ""

    def decode_lit(s: str) -> str:
        esc = {"n": "\n", "r": "", "t": " ", "b": "", "f": "", "(": "(", ")": ")", "\\": "\\"}
        return re.sub(r"\\([nrtbf()\\])", lambda mm: esc.get(mm.group(1), mm.group(1)), s)

    pieces = []
    for data in chunks:
        try:
            txt = data.decode("latin-1", "ignore")
        except Exception:
            continue
        if "Tj" not in txt and "TJ" not in txt:
            continue
        for m in re.finditer(r"(\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>)\s*Tj|\[(.*?)\]\s*TJ", txt, re.S):
            if m.group(1):
                tok = m.group(1)
                if tok.startswith("<"):
                    pieces.append(decode_hex(tok))
                else:
                    pieces.append(decode_lit(tok[1:-1]))
            else:
                arr = m.group(2) or ""
                buf = []
                for tm in re.finditer(r"\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>", arr):
                    tok = tm.group(0)
                    if tok.startswith("<"):
                        buf.append(decode_hex(tok))
                    else:
                        buf.append(decode_lit(tok[1:-1]))
                pieces.append("".join(buf))
    text = "".join(pieces).replace("\x00", "")
    return re.sub(r"[ \t]+", " ", text).strip()


def _pdf_extract_text(raw: bytes) -> str:
    """등기부 PDF에서 글자를 뽑는다. pypdf → pymupdf(fitz) → 최소 순수 파이썬 폴백 순서."""
    errors = []
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(raw))
        parts = []
        for pg in reader.pages[:20]:
            try:
                parts.append(pg.extract_text() or "")
            except Exception as e:
                errors.append(f"pypdf page: {e}")
        text = "\n".join(parts).strip()
        if text:
            return text
    except Exception as e:
        errors.append(f"pypdf: {e}")
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=raw, filetype="pdf")
        parts = []
        for i in range(min(doc.page_count, 20)):
            parts.append(doc.load_page(i).get_text() or "")
        doc.close()
        text = "\n".join(parts).strip()
        if text:
            return text
    except Exception as e:
        errors.append(f"fitz: {e}")
    try:
        text = _pdf_extract_text_naive(raw)
        if text:
            return text
    except Exception as e:
        errors.append(f"naive: {e}")
    if errors:
        try:
            app.logger.warning("registry pdf text extraction failed: %s", "; ".join(errors)[:300])
        except Exception:
            pass
    return ""


def _reg_dates(text):
    out = []
    if not text:
        return out
    for m in re.finditer(r"((?:19|20)\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*(\d{1,2})\s*(?::|시)\s*(\d{1,2})\s*분?)?", text):
        y, mo, d, hh, mm = m.groups()
        iso = f"{int(y):04d}-{int(mo):02d}-{int(d):02d}"
        if hh and mm:
            iso += f" {int(hh):02d}:{int(mm):02d}"
        out.append((m.start(), iso))
    for m in re.finditer(r"(?<!\d)((?:19|20)\d{2})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})(?!\d)(?:\s+(\d{1,2}):(\d{2}))?", text):
        y, mo, d, hh, mm = m.groups()
        if any(abs(p - m.start()) < 3 for p, _ in out):
            continue
        iso = f"{int(y):04d}-{int(mo):02d}-{int(d):02d}"
        if hh and mm:
            iso += f" {int(hh):02d}:{int(mm):02d}"
        out.append((m.start(), iso))
    out.sort()
    return out


def _reg_split_sections(text):
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in (text or "").replace("\r", "\n").split("\n")]
    idx = {}
    for i, ln in enumerate(lines):
        if not ln or len(ln) > 45:
            continue
        compact = re.sub(r"\s+", "", ln)
        if "gap" not in idx and "갑구" in compact and ("소유권" in compact or compact.strip("【】[]()").startswith("갑구")):
            idx["gap"] = i
        if "eul" not in idx and "을구" in compact and ("소유권" in compact or "권리" in compact or compact.strip("【】[]()").startswith("을구")):
            idx["eul"] = i
    out = {"gap": "", "eul": "", "all": "\n".join(lines), "found": False}
    if not idx:
        return out
    out["found"] = True
    order = sorted((v, k) for k, v in idx.items())
    for pos, (i, k) in enumerate(order):
        end = order[pos + 1][0] if pos + 1 < len(order) else len(lines)
        out[k] = "\n".join(lines[i + 1:end])
    return out


def _reg_entries(block):
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in (block or "").split("\n")]
    lines = [ln for ln in lines if ln]
    entries = []
    cur = None
    for ln in lines:
        if re.match(r"^순위\s*번호", ln):
            continue
        if re.match(r"^(?:열람|발급)\s*일시", ln):
            if cur:
                entries.append(cur)
            cur = None
            continue
        m = re.match(r"^(\d{1,3})\s+(?=\S)", ln)
        if m:
            if cur:
                entries.append(cur)
            cur = {"rank": m.group(1), "text": ln[m.end():].strip()}
        else:
            if cur is not None:
                cur["text"] += "\n" + ln
            else:
                entries.append({"rank": "", "text": ln})
    if cur:
        entries.append(cur)
    return entries


def _reg_clean_name(s):
    s = str(s or "")
    s = re.split(r"\s{2,}|\n|채무자|채권최고액|공동담보|단독|지분|주소|순위", s)[0]
    s = re.sub(r"[(){}\[\]]", " ", s)
    s = re.sub(r"[:：]", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,·-")
    return s[:40]


def _reg_is_cancel_entry(e):
    t = (e.get("text") or "").strip()
    return bool(re.match(r"^(?:등기)?말소(?:\s|$)", t))


def _reg_purpose(e):
    t = (e.get("text") or "").strip()
    return t.split(" ", 1)[0] if t else ""


def _reg_mark_cancelled(entries):
    cancelled_ranks = set()
    for i, e in enumerate(entries):
        t = e.get("text") or ""
        if _reg_is_cancel_entry(e):
            ref = re.search(r"(\d{1,3})\s*번", t)
            if ref:
                cancelled_ranks.add(ref.group(1))
            else:
                j = i - 1
                while j >= 0 and _reg_is_cancel_entry(entries[j]):
                    j -= 1
                if j >= 0 and entries[j].get("rank"):
                    cancelled_ranks.add(entries[j]["rank"])
    for e in entries:
        e["cancelled"] = bool(e.get("rank")) and e.get("rank") in cancelled_ranks
    return entries


def _reg_parse_owners(block):
    owners = []
    for e in _reg_entries(block):
        txt = e.get("text") or ""
        if "소유자" not in txt and "공유자" not in txt:
            continue
        m = re.search(r"(?:공유자|소유자)\s*[:：]?\s*([^\n(（]{1,40})", txt)
        if not m:
            continue
        name = _reg_clean_name(m.group(1))
        if not name or name in ("및", "기타사항", "미상"):
            continue
        ds = _reg_dates(txt)
        share = ""
        ms = re.search(r"지분\s*([0-9]+\s*/\s*[0-9]+)", txt)
        if ms:
            share = re.sub(r"\s+", "", ms.group(1))
        owners.append({
            "name": name,
            "changed_at": ds[0][1][:10] if ds else "",
            "share": share,
            "rank": e.get("rank") or "",
            "is_share": "공유자" in txt,
        })
    return owners


def _reg_collect_cautions(entries):
    out = []
    seen = set()
    for e in entries:
        if _reg_is_cancel_entry(e):
            continue
        t = e.get("text") or ""
        hits = [typ for typ, pat in REG_CAUTION_PATTERNS if re.search(pat, t)]
        if "가압류" in hits and "압류" in hits:
            hits.remove("압류")
        if "가등기" in hits and "소유권이전청구권" in hits:
            hits.remove("가등기")
        if not hits:
            continue
        ds = _reg_dates(t)
        for typ in hits:
            key = (typ, e.get("rank") or "", t[:60])
            if key in seen:
                continue
            seen.add(key)
            out.append({
                "type": typ,
                "rank": e.get("rank") or "",
                "date": ds[0][1][:10] if ds else "",
                "detail": re.sub(r"\s+", " ", t)[:140],
                "cancelled": bool(e.get("cancelled")),
            })
    return out


def _reg_collect_mortgages(entries):
    out = []
    for e in entries:
        if _reg_is_cancel_entry(e):
            continue
        t = e.get("text") or ""
        if "근저당권" not in t and "저당권" not in t:
            continue
        mc = re.search(r"채권최고액\s*(?:금)?\s*([\d,]+)\s*원", t) or re.search(r"금\s*([\d,]{3,})\s*원", t)
        amt = 0
        amt_txt = ""
        if mc:
            digits = re.sub(r"\D", "", mc.group(1))
            amt = int(digits) if digits else 0
            amt_txt = re.sub(r"\s+", " ", mc.group(0)).strip()
        creditor = ""
        mcr = re.search(r"채권자\s*[:：]?\s*([^\n]{1,60})", t)
        if mcr:
            creditor = _reg_clean_name(mcr.group(1))
        ds = _reg_dates(t)
        out.append({
            "rank": e.get("rank") or "",
            "creditor": creditor,
            "max_claim": amt,
            "max_claim_text": amt_txt,
            "date": ds[0][1][:10] if ds else "",
            "joint": "공동담보" in t,
            "detail": re.sub(r"\s+", " ", t)[:160],
            "cancelled": bool(e.get("cancelled")),
        })
    return out


def _reg_collect_other_rights(entries):
    out = []
    for e in entries:
        if _reg_is_cancel_entry(e):
            continue
        t = e.get("text") or ""
        for typ in REG_OTHER_RIGHT_TYPES:
            if typ in t:
                ds = _reg_dates(t)
                out.append({
                    "type": typ,
                    "rank": e.get("rank") or "",
                    "date": ds[0][1][:10] if ds else "",
                    "detail": re.sub(r"\s+", " ", t)[:140],
                    "cancelled": bool(e.get("cancelled")),
                })
                break
    return out


def _reg_viewed_at(t):
    for m in re.finditer(r"(?:열람|발급)\s*일시", t):
        seg = t[m.start(): m.start() + 140]
        ds = _reg_dates(seg)
        if ds:
            return ds[0][1]
    for m in re.finditer(r"열람\s*(?:일|일자)\s*[:：]?\s*([^\n]{6,30})", t):
        ds = _reg_dates(m.group(1))
        if ds:
            return ds[0][1]
    return ""


def _reg_property_kind(t):
    head = t[:1500]
    has_b = bool(re.search(r"[\[【]\s*건물\s*[\]】]|건물의\s*표시|건물등기|집합건물", head))
    has_l = bool(re.search(r"[\[【]\s*토지\s*[\]】]|토지의\s*표시|토지등기", head))
    if has_b and has_l:
        return "건물·토지"
    if has_b:
        return "건물"
    if has_l:
        return "토지"
    top = t[:300]
    if "건물" in top:
        return "건물"
    if "토지" in top:
        return "토지"
    return "확인 안 됨"


def _reg_address(t):
    head = t[:6000]
    region_re = re.compile(
        r"((?:서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도|제주도)[^\n]{2,60})"
    )
    m = re.search(r"(?:소재지\s*(?:\(도로명주소\))?|도로명주소)\s*[:：]?\s*([^\n]{4,80})", head)
    if m:
        a = re.sub(r"\s+", " ", m.group(1)).strip(" ,")
        rm = region_re.search(a)
        if rm:
            return re.sub(r"\s+", " ", rm.group(1)).strip()[:80]
    m2 = region_re.search(head)
    if m2:
        return re.sub(r"\s+", " ", m2.group(1)).strip()[:80]
    return ""


def _reg_private_rental(gap_entries, full_text):
    """[2026.12.27.2] 갑구 부기등기에서 민간임대주택·임대사업자 기재를 감지한다.

    기재가 없다고 해서 '민간임대 아님'으로 단정하지 않는다 — 없으면 등기부상 미확인으로 둔다.
    """
    terms = ("민간임대주택", "임대사업자")
    src = gap_entries if gap_entries else _reg_entries(full_text)
    hits = []
    for e in (src or []):
        txt = str(e.get("text") or "")
        found = [term for term in terms if term in txt]
        if not found:
            continue
        hits.append({
            "rank": e.get("rank") or "",
            "terms": found,
            "cancelled": bool(e.get("cancelled")),
            "detail": re.sub(r"\s+", " ", txt)[:180],
        })
    active = [h for h in hits if not h.get("cancelled")]
    if active:
        note = "등기부 갑구 부기등기에 민간임대주택·임대사업자 기재 확인"
    elif hits:
        note = "민간임대주택·임대사업자 기재가 있으나 말소된 것으로 표시됨(원본 대조 필요)"
    else:
        note = "등기부상 기재 미확인"
    return {
        "detected": bool(active),
        "terms": sorted({t for h in active for t in h.get("terms") or []}),
        "matches": hits,
        "note": note,
    }


def parse_registry_text(text: str) -> dict:
    """등기사항증명서 텍스트 → 갑구(소유자·주의 권리)·을구(근저당·전세권 등)·열람일 요약."""
    t = (text or "").replace("\r", "\n")
    t = re.sub(r"[ \t]+", " ", t)
    sec = _reg_split_sections(t)
    warnings = []
    if sec["found"]:
        gap_entries = _reg_mark_cancelled(_reg_entries(sec["gap"])) if sec["gap"] else []
        eul_entries = _reg_mark_cancelled(_reg_entries(sec["eul"])) if sec["eul"] else []
        if not sec["gap"]:
            warnings.append("갑구(소유권) 구분을 찾지 못했습니다.")
        if not sec["eul"]:
            warnings.append("을구(소유권 외의 권리) 구분을 찾지 못했습니다.")
    else:
        gap_entries = []
        eul_entries = []
        warnings.append("갑구·을구 구분을 찾지 못해 전체 본문에서 권리를 추출했습니다.")
    owners = _reg_parse_owners(sec["gap"]) if sec["gap"] else _reg_parse_owners(t)
    if not owners:
        warnings.append("소유자(갑구)를 찾지 못했습니다.")
    cautions = _reg_collect_cautions(gap_entries)
    mortgages = _reg_collect_mortgages(eul_entries)
    others = _reg_collect_other_rights(eul_entries)
    if not sec["found"]:
        cautions = _reg_collect_cautions(_reg_entries(t))
        mortgages = _reg_collect_mortgages(_reg_entries(t))
        others = _reg_collect_other_rights(_reg_entries(t))
    total = sum(int(m.get("max_claim") or 0) for m in mortgages if not m.get("cancelled"))
    owner = owners[-1] if owners else {}
    return {
        "owner": owner,
        "owners": owners,
        "cautions": cautions,
        "mortgages": mortgages,
        "max_claim_total": total,
        "other_rights": others,
        "viewed_at": _reg_viewed_at(t),
        "property_kind": _reg_property_kind(t),
        "address": _reg_address(t),
        "private_rental": _reg_private_rental(gap_entries, t),
        "text_chars": len(t.strip()),
        "warnings": warnings,
    }


def _registry_ex_from_row(old):
    raw_ex = old["extra_json"] if hasattr(old, "keys") and "extra_json" in old.keys() else (
        old.get("extra_json") if isinstance(old, dict) else "{}"
    )
    try:
        return json.loads(raw_ex) if isinstance(raw_ex, str) and raw_ex.strip() else (raw_ex if isinstance(raw_ex, dict) else {})
    except Exception:
        return {}


import threading as _reg_threading
import uuid as _reg_uuid

# ── 등기부 PDF 비동기 OCR 작업(핫픽스) ─────────────────────────────────────────
# Cloudtype 앞단 프록시가 30~60초 동기 응답을 끊는 문제 때문에, 업로드 검증만 동기로 끝내고
# 무거운 OCR·파싱·DB 저장은 백그라운드 스레드에서 돌린다. 상태는 메모리에만 TTL 10분 보관.
_REGISTRY_JOBS = {}
_REGISTRY_JOBS_LOCK = _reg_threading.Lock()
_REGISTRY_JOB_TTL_SEC = 600
_REGISTRY_JOB_MAX = 50


def _registry_job_cleanup_locked(now=None):
    now = now if now is not None else time.time()
    try:
        dead = []
        for k, v in _REGISTRY_JOBS.items():
            ts = float((v or {}).get("updated_ts") or (v or {}).get("created_ts") or 0)
            if now - ts > _REGISTRY_JOB_TTL_SEC:
                dead.append(k)
        for k in dead:
            _REGISTRY_JOBS.pop(k, None)
        if len(_REGISTRY_JOBS) > _REGISTRY_JOB_MAX:
            ordered = sorted(_REGISTRY_JOBS.items(), key=lambda kv: (kv[1] or {}).get("created_ts") or 0)
            for k, _v in ordered[: len(_REGISTRY_JOBS) - _REGISTRY_JOB_MAX]:
                _REGISTRY_JOBS.pop(k, None)
    except Exception:
        pass


def _registry_job_public(job):
    """작업 상태 공개 JSON — 완료(done)일 때만 기존 POST와 동일한 result를 담는다."""
    status = job.get("status") or "queued"
    out = {
        "ok": status != "error",
        "job_id": job.get("job_id") or "",
        "status": status,
        "done_pages": int(job.get("done_pages") or 0),
        "total_pages": int(job.get("total_pages") or 0),
        "message": job.get("message") or "",
    }
    if status == "done":
        res = job.get("result") or {}
        out["result"] = res
        out["ok"] = bool(res.get("ok", True))
    elif status == "error":
        out["error"] = job.get("error") or "등기부 분석 중 오류"
    return out


def _registry_analyze_and_store(lid, raw, filename, progress_cb=None, conn=None):
    """등기부 PDF 텍스트/OCR 추출 → 파싱 → 원본 저장 → 매물 extra_json 갱신. 기존 동기 POST 응답 본문을 반환."""
    own = conn is None
    if conn is None:
        conn = _get_listings_db()
    try:
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            raise RuntimeError("매물을 찾을 수 없습니다.")
        ex = _registry_ex_from_row(old)
        prev = ex.get("registry") if isinstance(ex.get("registry"), dict) else {}
        text, extract_mode = _pdf_extract_text_auto(raw, progress_cb=progress_cb)
        parsed = parse_registry_text(text) if text and len(text.strip()) >= 20 else None
        warnings = list(parsed.get("warnings") or []) if parsed else []
        if parsed:
            summary = dict(parsed)
        else:
            summary = {
                "owner": {}, "owners": [], "cautions": [], "mortgages": [], "max_claim_total": 0,
                "other_rights": [], "viewed_at": "", "property_kind": "확인 안 됨", "address": "",
                "text_chars": len((text or "").strip()),
            }
            warnings.append("PDF에서 글자를 읽지 못했습니다(스캔 이미지 PDF이고 OCR로도 글자를 읽지 못했어요). 원본 PDF 보기만 가능합니다.")
        if extract_mode == "ocr":
            warnings.append("글자가 아닌 이미지(조각) PDF라 한글 OCR로 읽었습니다. 숫자·이름이 일부 틀릴 수 있으니 원본과 대조해 주세요.")
        ocr_err_txt = (_PDF_LAST_OCR_ERR or "")[:160]
        if ocr_err_txt and extract_mode != "ocr":
            warnings.append("OCR 진단: " + ocr_err_txt)
        summary["ocr_error"] = ocr_err_txt
        summary["extract_mode"] = extract_mode
        summary["parsed"] = bool(parsed)
        summary["uploaded_at"] = _now_iso()
        summary["file_name"] = str(filename or "registry.pdf")[:120]
        summary["file_size"] = len(raw)
        summary["file_url"] = prev.get("file_url") or ""
        summary["file_path"] = prev.get("file_path") or ""
        if not summary.get("file_name"):
            summary["file_name"] = prev.get("file_name") or ""
        stored_new = False
        if supabase_store.is_enabled():
            try:
                up = supabase_store.upload_listing_registry(lid, raw)
                summary["file_url"] = up.get("url") or ""
                summary["file_path"] = up.get("path") or ""
                stored_new = True
                if prev.get("file_path") and prev.get("file_path") != summary["file_path"]:
                    supabase_store.delete_listing_registry(prev.get("file_path"))
            except Exception as e:
                warnings.append(f"원본 PDF 저장소 업로드 실패(요약은 저장됨): {str(e)[:120]}")
        else:
            warnings.append("로컬 저장 모드에서는 원본 PDF 보관을 지원하지 않아 요약만 저장했습니다.")
        summary["warnings"] = warnings
        ex["registry"] = summary
        ex_str = json.dumps(ex, ensure_ascii=False)
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _now_iso()})
            return {"ok": True, "registry": summary, "stored_new": stored_new, "listing": updated}
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return {"ok": True, "registry": summary, "stored_new": stored_new, "listing": _row_to_listing(row)}
    finally:
        if own:
            _close_db(conn)


def _registry_run_job(job_id, lid, raw, filename):
    """백그라운드 스레드: 기존 OCR 파이프라인을 그대로 돌리고 진행 상태를 _REGISTRY_JOBS에 기록."""
    with _REGISTRY_JOBS_LOCK:
        job = _REGISTRY_JOBS.get(job_id)
        if not job:
            return
        job["status"] = "running"
        job["message"] = "등기부 분석 중…"
        job["updated_ts"] = time.time()

    def _progress(done, total):
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if not j:
                return
            if total and int(total) > 0:
                j["total_pages"] = int(total)
            j["done_pages"] = int(done)
            j["updated_ts"] = time.time()

    try:
        result = _registry_analyze_and_store(lid, raw, filename, progress_cb=_progress)
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "done"
                j["message"] = "등기부 분석 완료"
                j["result"] = result
                if int(j.get("total_pages") or 0) > 0:
                    j["done_pages"] = int(j.get("total_pages") or 0)
                j["updated_ts"] = time.time()
    except Exception as exc:
        try:
            app.logger.warning("registry pdf async job failed: %s", str(exc)[:200])
        except Exception:
            pass
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "error"
                j["error"] = ("등기부 분석 중 오류: " + str(exc))[:280]
                j["message"] = ""
                j["updated_ts"] = time.time()


@app.post("/api/manager/listings/<int:lid>/registry-pdf")
def manager_upload_registry_pdf(lid: int):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물에만 등기부를 올릴 수 있습니다."), 403
        if str(old["status"] or "").strip() in ("계약진행", "거래완료"):
            return jsonify(ok=False, error="계약진행·거래완료된 매물은 등기부를 변경할 수 없습니다."), 403
        f = request.files.get("file")
        if not f:
            return jsonify(ok=False, error="업로드할 등기부 PDF 파일이 없습니다."), 400
        raw = f.read()
        if not raw:
            return jsonify(ok=False, error="빈 파일입니다."), 400
        if len(raw) > REGISTRY_PDF_MAX_BYTES:
            return jsonify(ok=False, error="등기부 PDF는 10MB 이하만 업로드할 수 있습니다."), 400
        if not raw.lstrip()[:5].startswith(b"%PDF"):
            return jsonify(ok=False, error="PDF 파일만 올릴 수 있습니다. 인터넷등기소에서 받은 등기부등본 PDF를 선택해 주세요."), 400
        fname = str(f.filename or "registry.pdf")[:120]
        async_wanted = str(request.args.get("async") or "").strip().lower() in ("1", "true", "yes", "on")
        if async_wanted:
            now = time.time()
            job_id = _reg_uuid.uuid4().hex
            with _REGISTRY_JOBS_LOCK:
                _registry_job_cleanup_locked(now)
                _REGISTRY_JOBS[job_id] = {
                    "job_id": job_id,
                    "lid": int(lid),
                    "user_id": u["id"],
                    "status": "queued",
                    "done_pages": 0,
                    "total_pages": 0,
                    "message": "등기부 분석 준비 중…",
                    "result": None,
                    "error": "",
                    "created_ts": now,
                    "updated_ts": now,
                }
            th = _reg_threading.Thread(target=_registry_run_job, args=(job_id, int(lid), raw, fname), daemon=True)
            th.start()
            return jsonify(ok=True, pending=True, job_id=job_id, status="queued", done_pages=0, total_pages=0, message="등기부 분석 준비 중…"), 202
        return jsonify(_registry_analyze_and_store(int(lid), raw, fname, conn=conn))
    except Exception as exc:
        return jsonify(ok=False, error=f"등기부 분석 중 오류: {exc}"), 500
    finally:
        _close_db(conn)


@app.get("/api/manager/listings/<int:lid>/registry-pdf/status/<job_id>")
def manager_registry_pdf_status(lid: int, job_id: str):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물만 확인할 수 있습니다."), 403
        now = time.time()
        with _REGISTRY_JOBS_LOCK:
            _registry_job_cleanup_locked(now)
            job = _REGISTRY_JOBS.get(str(job_id or ""))
            if job is not None:
                same_listing = int(job.get("lid") or 0) == int(lid)
                same_user = str(job.get("user_id")) == str(u["id"]) or u["role"] == "admin"
                if not (same_listing and same_user):
                    job = None
            payload = _registry_job_public(job) if job is not None else None
        if payload is None:
            return jsonify(ok=False, error="분석 작업을 찾을 수 없습니다(만료됐을 수 있어요)."), 404
        return jsonify(payload)
    except Exception as exc:
        return jsonify(ok=False, error="상태 확인 중 오류: " + str(exc)[:160]), 500
    finally:
        _close_db(conn)


# ── [2026.12.26.6] 매물분석(/map) 등기부 PDF 즉시 분석 — DB·Storage 영구 저장 0바이트 ────────
#    매물 등록 전 권리관계 검토용. 중개사 로그인 세션(_require_active_user)이 있어야 하며,
#    분석 결과는 메모리 임시 작업표(_REGISTRY_JOBS, TTL 10분)로만 돌려주고 아무것도 저장하지 않는다.
def _registry_analyze_ephemeral(raw, filename, progress_cb=None):
    """등기부 PDF 텍스트/OCR 추출 → 파싱만 수행(요약 dict 반환). DB·Storage 쓰기 없음."""
    text, extract_mode = _pdf_extract_text_auto(raw, progress_cb=progress_cb)
    parsed = parse_registry_text(text) if text and len(text.strip()) >= 20 else None
    warnings = list(parsed.get("warnings") or []) if parsed else []
    if parsed:
        summary = dict(parsed)
    else:
        summary = {
            "owner": {}, "owners": [], "cautions": [], "mortgages": [], "max_claim_total": 0,
            "other_rights": [], "viewed_at": "", "property_kind": "확인 안 됨", "address": "",
            "text_chars": len((text or "").strip()),
        }
        warnings.append("PDF에서 글자를 읽지 못했습니다(스캔 이미지 PDF이고 OCR로도 글자를 읽지 못했어요). 원본 PDF 보기만 가능합니다.")
    if extract_mode == "ocr":
        warnings.append("글자가 아닌 이미지(조각) PDF라 한글 OCR로 읽었습니다. 숫자·이름이 일부 틀릴 수 있으니 원본과 대조해 주세요.")
    ocr_err_txt = (_PDF_LAST_OCR_ERR or "")[:160]
    if ocr_err_txt and extract_mode != "ocr":
        warnings.append("OCR 진단: " + ocr_err_txt)
    summary["ocr_error"] = ocr_err_txt
    summary["extract_mode"] = extract_mode
    summary["parsed"] = bool(parsed)
    summary["uploaded_at"] = _now_iso()
    summary["file_name"] = str(filename or "registry.pdf")[:120]
    summary["file_size"] = len(raw)
    summary["warnings"] = warnings
    summary["ephemeral"] = True
    return summary


def _registry_run_ephemeral_job(job_id, raw, filename):
    """백그라운드 스레드: 매물분석 등기부 즉시 분석(저장 없음). 진행 상태만 _REGISTRY_JOBS에 기록."""
    with _REGISTRY_JOBS_LOCK:
        job = _REGISTRY_JOBS.get(job_id)
        if not job:
            return
        job["status"] = "running"
        job["message"] = "등기부 분석 중…"
        job["updated_ts"] = time.time()

    def _progress(done, total):
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if not j:
                return
            if total and int(total) > 0:
                j["total_pages"] = int(total)
            j["done_pages"] = int(done)
            j["updated_ts"] = time.time()

    try:
        summary = _registry_analyze_ephemeral(raw, filename, progress_cb=_progress)
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "done"
                j["message"] = "등기부 분석 완료"
                j["result"] = {"ok": True, "registry": summary, "stored_new": False, "ephemeral": True}
                if int(j.get("total_pages") or 0) > 0:
                    j["done_pages"] = int(j.get("total_pages") or 0)
                j["updated_ts"] = time.time()
    except Exception as exc:
        try:
            app.logger.warning("map registry pdf ephemeral job failed: %s", str(exc)[:200])
        except Exception:
            pass
        with _REGISTRY_JOBS_LOCK:
            j = _REGISTRY_JOBS.get(job_id)
            if j:
                j["status"] = "error"
                j["error"] = ("등기부 분석 중 오류: " + str(exc))[:280]
                j["message"] = ""
                j["updated_ts"] = time.time()


@app.post("/api/registry-pdf/analyze")
def map_registry_pdf_analyze():
    """매물분석(/map) 등기부 PDF 즉시 분석 — 중개사 로그인 필요, 결과는 저장하지 않고 임시 작업으로만 반환."""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        f = request.files.get("file")
        if not f:
            return jsonify(ok=False, code="NO_FILE", error="업로드할 등기부 PDF 파일이 없습니다."), 400
        raw = f.read()
        if not raw:
            return jsonify(ok=False, code="EMPTY", error="빈 파일입니다."), 400
        if len(raw) > REGISTRY_PDF_MAX_BYTES:
            return jsonify(ok=False, code="TOO_BIG", error="등기부 PDF는 10MB 이하만 업로드할 수 있습니다."), 400
        if not raw.lstrip()[:5].startswith(b"%PDF"):
            return jsonify(ok=False, code="NOT_PDF", error="PDF 파일만 올릴 수 있습니다. 인터넷등기소에서 받은 등기부등본 PDF를 선택해 주세요."), 400
        fname = str(f.filename or "registry.pdf")[:120]
        now = time.time()
        job_id = _reg_uuid.uuid4().hex
        with _REGISTRY_JOBS_LOCK:
            _registry_job_cleanup_locked(now)
            _REGISTRY_JOBS[job_id] = {
                "job_id": job_id,
                "lid": 0,
                "user_id": u["id"],
                "ephemeral": True,
                "status": "queued",
                "done_pages": 0,
                "total_pages": 0,
                "message": "등기부 분석 준비 중…",
                "result": None,
                "error": "",
                "created_ts": now,
                "updated_ts": now,
            }
        th = _reg_threading.Thread(target=_registry_run_ephemeral_job, args=(job_id, raw, fname), daemon=True)
        th.start()
        return jsonify(ok=True, pending=True, job_id=job_id, status="queued", done_pages=0, total_pages=0, message="등기부 분석 준비 중…"), 202
    except Exception as exc:
        return jsonify(ok=False, error=f"등기부 분석 중 오류: {exc}"), 500
    finally:
        _close_db(conn)


@app.get("/api/registry-pdf/status/<job_id>")
def map_registry_pdf_status(job_id: str):
    """매물분석 등기부 즉시 분석 진행 상태 — 같은 사용자의 임시 작업만 반환(TTL 10분, 저장 없음)."""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        now = time.time()
        with _REGISTRY_JOBS_LOCK:
            _registry_job_cleanup_locked(now)
            job = _REGISTRY_JOBS.get(str(job_id or ""))
            if job is not None:
                if not job.get("ephemeral") or str(job.get("user_id")) != str(u["id"]):
                    job = None
            payload = _registry_job_public(job) if job is not None else None
        if payload is None:
            return jsonify(ok=False, error="분석 작업을 찾을 수 없습니다(만료됐을 수 있어요)."), 404
        return jsonify(payload)
    except Exception as exc:
        return jsonify(ok=False, error="상태 확인 중 오류: " + str(exc)[:160]), 500
    finally:
        _close_db(conn)


@app.delete("/api/manager/listings/<int:lid>/registry-pdf")
def manager_delete_registry_pdf(lid: int):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물만 수정할 수 있습니다."), 403
        if str(old["status"] or "").strip() in ("계약진행", "거래완료"):
            return jsonify(ok=False, error="계약진행·거래완료된 매물은 등기부를 삭제할 수 없습니다."), 403
        ex = _registry_ex_from_row(old)
        prev = ex.pop("registry", None)
        if supabase_store.is_enabled() and isinstance(prev, dict) and prev.get("file_path"):
            supabase_store.delete_listing_registry(prev.get("file_path"))
        ex_str = json.dumps(ex, ensure_ascii=False)
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _now_iso()})
            return jsonify(ok=True, registry=None, listing=updated)
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return jsonify(ok=True, registry=None, listing=_row_to_listing(row))
    finally:
        _close_db(conn)


@app.post("/api/manager/listings/<int:lid>/photos")
def manager_upload_listing_photo(lid: int):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물에만 사진을 올릴 수 있습니다."), 403
        if str(old["status"] or "").strip() in ("계약진행", "거래완료"):
            return jsonify(ok=False, error="계약진행·거래완료된 매물은 사진을 변경할 수 없습니다."), 403
        f = request.files.get("file")
        if not f:
            return jsonify(ok=False, error="업로드할 사진 파일이 없습니다."), 400
        raw = f.read()
        if len(raw) > 8 * 1024 * 1024:
            return jsonify(ok=False, error="사진은 8MB 이하만 업로드할 수 있습니다."), 400
        try:
            data_url = auth_db.process_image_to_data_url(raw, max_side=1280)
        except Exception:
            return jsonify(ok=False, error="지원하지 않는 이미지 파일입니다."), 400
        raw_ex = old["extra_json"] if hasattr(old, "keys") and "extra_json" in old.keys() else (old.get("extra_json") if isinstance(old, dict) else "{}")
        try:
            ex = json.loads(raw_ex) if isinstance(raw_ex, str) and raw_ex.strip() else (raw_ex if isinstance(raw_ex, dict) else {})
        except Exception:
            ex = {}
        photos = ex.get("photos") if isinstance(ex.get("photos"), list) else []
        if len(photos) >= 12:
            return jsonify(ok=False, error="사진은 매물당 최대 12장까지 등록할 수 있습니다."), 400
        if supabase_store.is_enabled():
            import base64 as _b64
            jpg_bytes = _b64.b64decode(data_url.split(",", 1)[1])
            up = supabase_store.upload_listing_photo(lid, jpg_bytes, "image/jpeg")
            entry = {"url": up["url"], "path": up["path"], "uploaded_at": _now_iso()}
        else:
            entry = {"url": data_url, "path": "", "uploaded_at": _now_iso()}
        photos.append(entry)
        ex["photos"] = photos
        ex_str = json.dumps(ex, ensure_ascii=False)
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _now_iso()})
            return jsonify(ok=True, photo=entry, photos=photos, listing=updated)
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return jsonify(ok=True, photo=entry, photos=photos, listing=_row_to_listing(row))
    except Exception as exc:
        return jsonify(ok=False, error=f"사진 업로드 중 오류: {exc}"), 500
    finally:
        _close_db(conn)


@app.delete("/api/manager/listings/<int:lid>/photos")
def manager_delete_listing_photo(lid: int):
    b = request.get_json(silent=True) or {}
    target_url = str(b.get("url") or "").strip()
    target_path = str(b.get("path") or "").strip()
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old = supabase_store.get_listing(lid) if supabase_store.is_enabled() else conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        if not old:
            return jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404
        if u["role"] != "admin" and old["owner_user_id"] != u["id"]:
            return jsonify(ok=False, error="본인 매물만 수정할 수 있습니다."), 403
        if str(old["status"] or "").strip() in ("계약진행", "거래완료"):
            return jsonify(ok=False, error="계약진행·거래완료된 매물은 사진을 삭제할 수 없습니다."), 403
        raw_ex = old["extra_json"] if hasattr(old, "keys") and "extra_json" in old.keys() else (old.get("extra_json") if isinstance(old, dict) else "{}")
        try:
            ex = json.loads(raw_ex) if isinstance(raw_ex, str) and raw_ex.strip() else (raw_ex if isinstance(raw_ex, dict) else {})
        except Exception:
            ex = {}
        photos = ex.get("photos") if isinstance(ex.get("photos"), list) else []
        kept = []
        removed_path = target_path
        for p in photos:
            if (target_url and p.get("url") == target_url) or (target_path and p.get("path") == target_path):
                removed_path = removed_path or p.get("path") or ""
                continue
            kept.append(p)
        if supabase_store.is_enabled() and removed_path:
            supabase_store.delete_listing_photo(removed_path)
        ex["photos"] = kept
        ex_str = json.dumps(ex, ensure_ascii=False)
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _now_iso()})
            return jsonify(ok=True, photos=kept, listing=updated)
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return jsonify(ok=True, photos=kept, listing=_row_to_listing(row))
    finally:
        _close_db(conn)


@app.get("/api/manager/export")
def manager_export():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        rows = conn.execute(
            "SELECT * FROM listings WHERE owner_user_id = ? ORDER BY id ASC",
            (u["id"],),
        ).fetchall()
        payload = {
            "app": "bibi-map-manager",
            "version": 2,
            "exported_at": _now_iso(),
            "settings": _read_office_settings(conn, u),
            "listings": [_row_to_listing(r) for r in rows],
        }
        return jsonify(payload)
    finally:
        conn.close()


@app.post("/api/manager/import")
def manager_import():
    b = request.get_json(silent=True) or {}
    items = b.get("listings")
    if not isinstance(items, list):
        return jsonify(ok=False, error="listings 배열이 포함된 백업 JSON이 필요합니다."), 400
    replace = bool(b.get("replace"))
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        if replace:
            conn.execute("DELETE FROM listings WHERE owner_user_id = ?", (u["id"],))
        if isinstance(b.get("settings"), dict):
            s = b["settings"]
            allowed = ("office_name", "broker_name", "reg_no", "office_addr", "office_phone")
            vals = {k: str(s.get(k) if k in s else (u[k] or "")).strip() for k in allowed}
            conn.execute(
                "UPDATE users SET office_name=?, broker_name=?, reg_no=?, office_addr=?, office_phone=? WHERE id=?",
                (vals["office_name"], vals["broker_name"], vals["reg_no"], vals["office_addr"], vals["office_phone"], u["id"]),
            )
        now = _now_iso()
        added = 0
        for it in items:
            if not isinstance(it, dict):
                continue
            addr = str(it.get("address") or "").strip()
            title = str(it.get("title") or "").strip() or addr or "복원 매물"
            conn.execute(
                """
                INSERT INTO listings (
                    owner_user_id, title, deal_type, prop_type, status, address, road_address,
                    lat, lng, price_man, rent_man, mgmt_fee_man,
                    area_exclusive_sqm, area_supply_sqm, area_land_sqm,
                    floor, total_floor, rooms, direction, parking, approval_date,
                    features, private_memo, created_at, updated_at
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                (
                    u["id"],
                    title,
                    str(it.get("deal_type") or "매매").strip(),
                    str(it.get("prop_type") or "상가").strip(),
                    str(it.get("status") or "접수").strip(),
                    addr,
                    str(it.get("road_address") or "").strip(),
                    _clean_coord(it.get("lat")),
                    _clean_coord(it.get("lng")),
                    _clean_int(it.get("price_man")),
                    _clean_int(it.get("rent_man")),
                    _clean_float(it.get("mgmt_fee_man")),
                    _clean_float(it.get("area_exclusive_sqm")),
                    _clean_float(it.get("area_supply_sqm")),
                    _clean_float(it.get("area_land_sqm")),
                    str(it.get("floor") or "").strip(),
                    str(it.get("total_floor") or "").strip(),
                    str(it.get("rooms") or "").strip(),
                    str(it.get("direction") or "").strip(),
                    str(it.get("parking") or "").strip(),
                    str(it.get("approval_date") or "").strip(),
                    str(it.get("features") or "").strip(),
                    str(it.get("private_memo") or "").strip(),
                    str(it.get("created_at") or now),
                    str(it.get("updated_at") or now),
                ),
            )
            added += 1
        conn.commit()
        return jsonify(ok=True, imported=added)
    finally:
        conn.close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=False)
