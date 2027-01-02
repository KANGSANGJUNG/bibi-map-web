import base64
import collections
import contextvars
import gzip
import hashlib
import hmac
import html as html_lib
import io
import json
import math
import os
import re
import secrets
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import time
import urllib.parse
import concurrent.futures
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import requests
from flask import Flask, Response, jsonify, make_response, redirect, request, send_from_directory, stream_with_context
from PIL import Image, ImageDraw
import auth_db
import crypto_store
import supabase_store
from floor_data import load_floors
from sajik_data import load_public
from store_data import load_stores
from trade_data import load_trades
# [2027.01.02.8] .95 2번 — 건물 기준시가(시가표준액 참고) 추정·연도별 추이 단일 출처 모듈
import bldg_std_price

# [2026.12.27.4] 1단계 소스 정리 — 등기부 OCR·파싱(ocr.py) / 직방 연동(zigbang.py) 모듈 분리
from ocr import (
    REGISTRY_PDF_MAX_BYTES, REG_CAUTION_PATTERNS, REG_OTHER_RIGHT_TYPES,
    OCR_MAX_PAGES, OCR_DPI, OCR_MAX_SIDE, OCR_DET_LIMIT_SIDE, OCR_DET_THRESH, OCR_DET_BOX_THRESH,
    OCR_REC_BATCH_NUM, OCR_ENABLE_CPU_MEM_ARENA, OCR_SELFTEST_TEXT,
    _OCR_MODEL_FILES, _OCR_MODEL_DIR, _ocr_model_root_dir, _ocr_models_info, _ocr_engine,
    _ocr_rows_from_result, _ocr_clean_text, _ocr_rss_mb, _ocr_peak_rss_mb, _ocr_malloc_trim,
    _ocr_mem_limit_mb, _ocr_diag_save, _ocr_diag_load, _ocr_unpack_result, _pdf_ocr_text,
    _pdf_extract_text_auto, _ocr_selftest, ocr_diag_payload,
    _pdf_extract_text, _pdf_extract_text_naive,
    _reg_dates, _reg_split_sections, _reg_entries, _reg_clean_name, _reg_is_cancel_entry,
    _reg_purpose, _reg_mark_cancelled, _reg_parse_owners, _reg_collect_cautions,
    _reg_collect_mortgages, _reg_collect_other_rights, _reg_viewed_at, _reg_property_kind,
    _reg_address, _reg_private_rental, parse_registry_text, _registry_ex_from_row,
    _reg_threading, _reg_uuid,
    _REGISTRY_JOBS, _REGISTRY_JOBS_LOCK, _REGISTRY_JOB_TTL_SEC, _REGISTRY_JOB_MAX,
    _registry_job_cleanup_locked, _registry_job_public,
    _registry_analyze_and_store, _registry_run_job,
    _registry_analyze_ephemeral, _registry_run_ephemeral_job,
)
from zigbang import (
    encode_geohash, _zb_headers, _ZB_CACHE, _zb_cached, _zigbang_on_danjis, _live_similar_from_danjis,
    _zb_get_json, zigbang_danji_by_pnu, zigbang_danji_detail_cached, zigbang_rt_prices,
    zigbang_rt_prices_full, _zb_date_parts, _zb_trade_item,
    _zb_nearby_rent_samples, _zb_rent_similar_items, _zb_complex_ratio_candidates,
    _zigbang_danji_detail, _find_zigbang_danji, ZB_DANJI_TRAN_TYPES, _zigbang_danji_listings_one,
    _zigbang_danji_listings, _zigbang_store_listings, ZB_HOUSE_ITEMS_URL, _zigbang_house_list,
    _zigbang_house_detail, ZB_HOUSE_URL_SEG, _map_house_listing, _zigbang_house_listings,
    _zb_item_url_from_list, _map_danji_listing, _map_store_listing, _zigbang_store_detail,
)

# [2026.12.27.5] 2단계 소스 정리 — 건축물대장·인허가(building_api.py) / 입지·사업자 상태(legal_api.py) 모듈 분리
from building_api import (
    ARCHHUB_MCP_URL, PERMIT_HISTORY_TTL, PERMIT_HISTORY_SOURCE, PERMIT_HISTORY_NOTE,
    PERMIT_ALTER_TYPES, PERMIT_REMODEL_TYPES, _parse_permit_history_text, _permit_history_cached,
    EXPOS_API_URL, EXPOS_TTL_SEC, EXPOS_NUM_ROWS, EXPOS_MAX_PAGES, EXPOS_MAX_ROOMS, EXPOS_LARGE_TOTAL,
    DONG_API_URL, DONG_TTL_SEC, DONG_FLR_MAX_PAGES, EXPOS_SOURCE,
    EXPOS_COMMON_EXCLUDE_WORDS, EXPOS_COMMON_INCLUDE_WORDS, _expos_api_key, _flr_rank,
    _expos_fetch_page, _expos_is_residential_common, _expos_build_rooms, _exclusive_parts_info,
    EXPOS_DONG_MAX_PAGES, EXPOS_DONG_PAGE_BUDGET_SEC, EXPOS_DONG_TTL_SEC, _exclusive_dong_info,
    _bldhub_get, _bldhub_get_retry, _dong_data, _ledger_building_info, LEDGER_SOURCE,
)
from legal_api import (
    _kakao_place_search, _walk_min, _legal_place_texts, _legal_place_info,
    _biz_no_checksum_ok, biz_status_payload,
)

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


# [2026.12.28.2] '성수동2가'·'수성동3가'·'동인동1가'처럼 동 이름 뒤에 'N가'가 붙는 법정동 표기도
#   하나의 동 토큰으로 인식한다. 예전 정규식은 '동' 바로 뒤 숫자 '2'를 번지로 잘못 읽어
#   '성수동2가 835' → 지번 '2' → 토지이음 PNU 1120011400100020000(다른 동)으로 샜다.
_DONG_GA = r"(?:\d{1,2}가)?"


def extract_jibun(text: str):
    t = (text or "").strip()
    # '사직동 98-8' 처럼 동·읍·면·리 뒤에 오는 지번만 취한다 (도로명 주소의 건물번호를 지번으로 오인하지 않게).
    m = re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*산?\s*(\d{1,4})(?:-(\d{1,4}))?", t)
    if not m and re.fullmatch(r"산?\s*\d{1,4}(?:-\d{1,4})?", t):
        m = re.fullmatch(r"산?\s*(\d{1,4})(?:-(\d{1,4}))?", t)
    if not m:
        return None
    bun = str(int(m.group(1)))
    ji = str(int(m.group(2))) if m.group(2) else ""
    return f"{bun}-{ji}" if ji and ji != "0" else bun


def extract_umd(text: str):
    # '일산동구'의 '일산동'처럼 시·군·구 이름 일부를 동으로 잘라 쓰지 않도록 뒤에 한글이 오지 않는 토큰만 취한다.
    m = re.search(r"([가-힣]+(?:동|읍|면)" + _DONG_GA + r")(?![가-힣])", text or "")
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
    m = re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*(?:산\s*)?(\d{1,4})(?:-(\d{1,4}))?", text)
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
    gbn = "2" if re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*산", text) else "1"
    return f"{hit['code']}{gbn}{bun}{ji}"


_TRADES_CACHE = None


def _trade_payload():
    global _TRADES_CACHE
    if _TRADES_CACHE is None:
        _TRADES_CACHE = load_trades()
    return _TRADES_CACHE


_APT_KW = ("공동주택", "아파트")
# [2027.01.01.17] .83 1번 — `자동차`(자동차관련시설: 정비공장·검사장·매매장 등)를 상업·업무에서 공장·창고(_FAC_KW)로 이동(A안 확정).
#   · 경기 평택시 합정동 52(`자동차관련시설`) → `공장·창고` 배지 · 실거래 핀테이트 INDUSTRIAL/콘마켓 indu · compute_floor_rent None(상가 임대 호가 차단)
_FAC_KW = ("공장", "창고", "위험물저장", "분뇨", "자원순환", "운수", "자동차")
_COMM_KW = (
    "근린생활", "업무", "판매", "숙박", "위락", "운동", "의료", "교육연구",
    "문화", "종교", "상가", "소매",
    "장례", "동물",
)
_HOUSE_KW = ("단독주택", "다가구", "다중주택")
_ROW_KW = ("다세대", "연립주택", "연립")


_SCHOOL_NAME_KW = ("초등학교", "중학교", "고등학교", "대학교", "유치원", "특수학교")


def _is_school_building(building) -> bool:
    """건축물대장 주용도가 '교육연구시설'이고 건물명이 학교인 경우 — 상업·업무로 단정하지 않기 위한 확인이다."""
    b = building or {}
    txt = f"{b.get('main_purps') or ''} {b.get('bld_nm') or ''}"
    if "교육연구" not in txt:
        return False
    return any(k in txt for k in _SCHOOL_NAME_KW)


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
    if building.get("has_vworld_building"):
        # VWorld 건물통합정보에서 실제 건물이 확인된 필지(대장 미조회·총괄표제부 0건) → 나대지 아님
        return False
    try:
        tot = float(building.get("tot_area") or 0)
        arch = float(building.get("arch_area") or 0)
        grnd = int(float(building.get("grnd_flr") or 0))
        ugrnd = int(float(building.get("ugrnd_flr") or 0))
    except Exception:
        return False
    return tot <= 0 and arch <= 0 and grnd <= 0 and ugrnd <= 0


def _floor_kind_shares(floors, building=None):
    """층별현황 목록 → 유형별 면적 비중(분류되는 층만 모수).
    예전에는 중복 제거된 floor_uses(문자열 목록)로 개수만 셈해 '오피스텔+근생' 건물의
    오피스텔 비중이 1/2·1/3로 줄어 세분을 놓쳤다. 이제 실제 층 면적으로 가중한다."""
    rows = [f for f in (floors or []) if isinstance(f, dict)]
    if not rows and building:
        rows = [{"mainPurps": u, "area": 0} for u in (building.get("floor_uses") or []) if u]
    agg = collections.defaultdict(float)
    for f in rows:
        u = str(f.get("mainPurps") or "").strip()
        if not u:
            continue
        k = classify_main_purps(u)
        if not k:
            continue
        try:
            a = float(f.get("area") or 0)
        except Exception:
            a = 0.0
        agg[k] += a if a > 0 else 1.0
    total = sum(agg.values())
    if total <= 0:
        return {}
    return {k: v / total for k, v in agg.items()}


def _refine_prop_kind_by_floors(prop_kind: str, building, pnu, floors=None, detail=None, detail_checked=False):
    """건축물대장 주용도가 '공동주택'·'업무시설'처럼 뭉뚱그려져 있을 때
    층별 주용도(면적 가중 과반)와 기타용도(etc_purps)로 유형을 보수적으로 세분한다.

    [2026.12.28.2] 전국 건물 전수 점검에서 나온 오분류 수정:
      · 역삼동 719-24 등 업무시설 18층(층별 오피스텔 24/30층) → 예전엔 중복제거 floor_uses '1/3'로 상업·업무에 남음 → 오피스텔
      · 부전동 394-34 공동주택 5층(층별 다세대 5/6층) → 예전엔 '1/2'로 아파트에 남음 → 연립·다세대
      · 중동 1199-4 공동주택(아파트 86%·오피스텔 12%) → 기타용도 문자열에 '오피스텔'이 있다는 이유로 오피스텔이 되던 것 → 아파트 유지
    반환: (prop_kind, basis) — 세분·보정했을 때만 basis가 채워진다.
    """
    if prop_kind not in ("아파트", "상업·업무", ""):
        return prop_kind, ""
    b = building or {}
    # 1) 층별 주용도 — 실제 층 면적 가중 비중이 50%를 넘는 유형만 채택한다
    rows = floors
    if not rows and isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit():
        rows = floors_for_pnu(pnu)
    if not rows:
        # [2026.12.31.2] .48 — 조회 파이프라인이 이미 받아 둔 핀테이트 상세가 있으면 다시 호출하지 않는다.
        if not detail_checked:
            detail = _fintate_parcel_detail(pnu) if (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()) else None
        if detail:
            rows = _fintate_floors(detail, _fintate_pick_building(detail))
    shares = _floor_kind_shares(rows, b)
    if shares:
        top_kind, top_share = max(shares.items(), key=lambda kv: kv[1])
    else:
        top_kind, top_share = None, 0.0
    if top_kind and top_share > 0.5:
        pct = f"{top_share * 100:.0f}%"
        if prop_kind == "아파트" and top_kind in ("연립·다세대", "오피스텔"):
            return top_kind, f"건축물대장 층별 주용도({top_kind} 면적 {pct}) 기준"
        if prop_kind in ("상업·업무", "") and top_kind in ("오피스텔", "연립·다세대"):
            return top_kind, f"건축물대장 층별 주용도({top_kind} 면적 {pct}) 기준"
        if prop_kind == "아파트" and top_kind == "아파트":
            return "아파트", ""  # 층별도 아파트 과반 → 기타용도 문자열에 오피스텔이 있어도 아파트 유지
        if prop_kind == "상업·업무" and top_kind == "상업·업무":
            return "상업·업무", ""
    # 2) 층별 근거가 약할 때만 기타용도(etc_purps)로 보수적 세분
    etc = (b.get("etc_purps") or "").strip()
    if etc:
        has_off = "오피스텔" in etc
        has_row = any(k in etc for k in _ROW_KW)
        has_apt = "아파트" in etc
        if prop_kind == "아파트":
            if has_apt:
                return prop_kind, ""
            if has_off and has_row:
                nm = b.get("bld_nm") or ""
                if "오피스텔" in nm:
                    return "오피스텔", f"건축물대장 기타용도({etc}) · 건물명 기준"
                if top_kind in ("연립·다세대", "오피스텔") and top_share > 0.34:
                    return top_kind, f"건축물대장 층별 주용도({top_kind} 면적 {top_share * 100:.0f}%) 기준"
                return "오피스텔", f"건축물대장 기타용도({etc}) 기준"
            if has_off:
                return "오피스텔", f"건축물대장 기타용도({etc}) 기준"
            if has_row:
                return "연립·다세대", f"건축물대장 기타용도({etc}) 기준"
        if prop_kind in ("상업·업무", ""):
            if has_off and not has_row:
                return "오피스텔", f"건축물대장 기타용도({etc}) 기준"
            if has_row and not has_off:
                return "연립·다세대", f"건축물대장 기타용도({etc}) 기준"
    return prop_kind, ""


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
    "한 필지에 주건축물이 여러 동이면 공동주택(아파트·연립·다세대)을 우선하고 연면적이 가장 큰 주건축물 기준입니다."
)
_FINTATE_BLD_KEYS = (
    "buildingName", "dongName", "roadAddress", "jibunAddress", "mainUse", "useEtc",
    "mainAnnex", "structure", "roof", "siteArea", "buildingArea", "totalFloorArea",
    "buildingCoverageRatio", "floorAreaRatio", "heightM", "groundFloors", "basementFloors",
    "householdCount", "parkingTotal", "approvalDate", "permitDate", "ledgerKind",
)
_FINTATE_FLR_KEYS = ("dongName", "name", "use", "useEtc", "areaM2", "structure")

# [2026.12.30.4] .39 — 핀테이트 429(약 45초 차단) 단기 네거티브 캐시.
#   429 를 받은 뒤 45초 동안은 같은 필지의 필지거래·건축물대장·공적자료·주변 dots 호출을 모두 건너뛰어
#   한 조회에서 3초 타임아웃×3~4회를 반복 대기하지 않게 한다.
_FINTATE_BAN_UNTIL = {"ts": 0.0}
FINTATE_BAN_SEC = 45


def _fintate_rate_limited():
    return time.time() < float(_FINTATE_BAN_UNTIL.get("ts") or 0.0)


def _fintate_mark_rate_limited():
    _FINTATE_BAN_UNTIL["ts"] = time.time() + FINTATE_BAN_SEC


# [2026.12.31.2] .48 — 타임아웃·네트워크 오류로 실패한 PNU 는 90초 동안 다시 시도하지 않는 짧은 실패 메모.
#   (같은 조회 안에서 유형 세분·토지 백업·비교사례가 같은 3초 타임아웃을 2~3번 반복 대기하던 문제)
_FINTATE_DETAIL_FAIL = {}
FINTATE_DETAIL_FAIL_TTL_SEC = 90


def _fintate_parcel_detail(pnu):
    """19자리 PNU → 핀테이트 필지 상세(건축물대장 buildings·floors 포함, 7일 캐시).
    네트워크 실패·429·404 는 None(캐시 안 함). 건축물대장 필드가 없는 응답도 None.
    [2026.12.31.2] .48 — 타임아웃·네트워크 오류 실패는 90초 실패 메모로 반복 대기를 막는다."""
    if not (isinstance(pnu, str) and re.fullmatch(r"\d{19}", pnu or "")):
        return None
    key = f"fintate_parcel3:{pnu}"
    hit = _cache_read(key, FINTATE_BUILDING_TTL)
    if hit is not None:
        return hit or None
    if _fintate_rate_limited():
        return None
    if time.time() < float(_FINTATE_DETAIL_FAIL.get(pnu) or 0):
        return None
    try:
        r = requests.get(
            FINTATE_PARCEL_URL + pnu,
            headers={"User-Agent": "BibiMapExplorer/1.0", "Accept": "application/json"},
            timeout=3.0,
        )
        if r.status_code == 429:
            _fintate_mark_rate_limited()
            return None
        if r.status_code != 200:
            return None
        d = r.json()
    except Exception:
        _FINTATE_DETAIL_FAIL[pnu] = time.time() + FINTATE_DETAIL_FAIL_TTL_SEC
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
    _FINTATE_DETAIL_FAIL.pop(pnu, None)
    _cache_write(key, slim)
    return slim


def _fintate_parcel_detail_retry(pnu):
    """[2026.12.31.18] .64 — 실패 메모(_FINTATE_DETAIL_FAIL)를 지우고 1회만 다시 조회한다.
    429 차단 중이면 _fintate_parcel_detail 이 네트워크 호출 없이 바로 None 을 돌려준다."""
    try:
        _FINTATE_DETAIL_FAIL.pop(pnu, None)
    except Exception:
        pass
    return _fintate_parcel_detail(pnu)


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
    [2026.12.27.11] 주건축물 중 공동주택(아파트·연립·다세대)을 우선하고, 같은 우선순위끼리는
    연면적(totalFloorArea)이 가장 큰 동 → 세대수 최대 → 최신 사용승인일 순으로 고른다.
    (예: 초읍동 505 — 아파트 단지 필지에 섞인 옛 1977년 단독주택 64.66㎡ 대신
     초읍우신그린피아아파트 1호동 22,262㎡를 대표 주건축물로 선정)"""
    mains = _fintate_main_buildings(detail)
    if not mains:
        return None

    def _num(v):
        try:
            return float(v or 0)
        except Exception:
            return 0.0

    def _is_comm(b):
        mu = f"{b.get('mainUse') or ''} {b.get('useEtc') or ''}"
        return any(k in mu for k in ("공동주택", "아파트", "다세대", "연립"))

    def _key(pair):
        idx, b = pair
        apr = (_fintate_ymd(b.get("approvalDate")) or _fintate_ymd(b.get("permitDate")) or "00000000")
        # [2026.12.31.6] .52 5번 — 총괄표제부·표제부 재확인: 면적·층수가 전부 0인 표제부(예: 부산광역시청 연산동 1000
        #   총괄표제부 행)를 대표 건물로 고르면 '토지(나대지)'로 오판된다 → 실데이터가 있는 행을 우선한다.
        has_data = 1 if (_num(b.get("totalFloorArea")) > 0 or _num(b.get("groundFloors")) > 0 or _num(b.get("buildingArea")) > 0) else 0
        return (
            0 if has_data else 1,
            0 if _is_comm(b) else 1,
            -_num(b.get("totalFloorArea")),
            -_num(b.get("householdCount")),
            -int(apr),
            idx,
        )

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


# ── [2026.12.31.9] .55 2번 — 주차대수·세대수 키 폴백 단일 헬퍼 ──────────────────────────
#   건축물대장 원문 · 핀테이트 · 콘마켓 · VWorld 요약마다 키 이름이 달라 한 곳에서만 찾는다.
#   (클라이언트 modules/parking_field.js 의 PARKING_KEYS · HOUSEHOLD_KEYS 와 같은 순서)
_PARKING_CNT_KEYS = ("parking_cnt", "parkingTotal", "total_parking_cnt", "parking", "total_parking", "parking_count", "parkingCount")
_HOUSEHOLD_CNT_KEYS = ("hhld_cnt", "householdCount", "household_cnt", "total_house_cnt", "household_count", "hhldCount", "total_household_cnt")


def _pick_positive_int(d, keys):
    if not isinstance(d, dict):
        return 0
    for k in keys:
        v = d.get(k)
        if v is None or v == "":
            continue
        try:
            n = int(float(str(v).replace(",", "").strip()))
        except Exception:
            continue
        if n > 0:
            return n
    return 0


def _pick_parking_count(d):
    return _pick_positive_int(d, _PARKING_CNT_KEYS)


def _pick_household_count(d):
    return _pick_positive_int(d, _HOUSEHOLD_CNT_KEYS)


def _building_parking_info(b):
    """building dict(또는 건물 요약 응답) → {"parking_cnt", "hhld_cnt"} 공통 키 폴백."""
    b = b if isinstance(b, dict) else {}
    return {"parking_cnt": _pick_parking_count(b), "hhld_cnt": _pick_household_count(b)}


def _dong_parking_totals(dong_data):
    """동별 표제부(_dong_data)의 세대수·주차대수 합산 폴백(아파트 다동 단지)."""
    dd = dong_data if isinstance(dong_data, dict) else {}
    dongs = dd.get("dongs") if isinstance(dd.get("dongs"), list) else []
    pk = int(dd.get("parking_total") or 0) or sum(int(d.get("parking_cnt") or 0) for d in dongs if isinstance(d, dict))
    hh = int(dd.get("hhld_total") or 0) or sum(int(d.get("hhld_cnt") or 0) for d in dongs if isinstance(d, dict))
    return {"parking_cnt": pk, "hhld_cnt": hh}


def _fintate_dongs(detail):
    """[2027.01.01.18] .84 6번 — 필지 안 모든 동(주건축물 + 부속건축물) 목록.
    각 동의 표제부 필드 + 그 동의 층별현황(floors[])을 그대로 담는다(대표 1동 필드는 기존 그대로 유지)."""
    blds = [b for b in ((detail or {}).get("buildings") or []) if isinstance(b, dict)]

    def _num(v):
        try:
            return float(v or 0)
        except Exception:
            return 0.0

    rows = []
    for idx, b in enumerate(blds):
        tot = _num(b.get("totalFloorArea"))
        arch = _num(b.get("buildingArea"))
        grnd = int(_num(b.get("groundFloors")))
        ugrnd = int(_num(b.get("basementFloors")))
        if not (tot > 0 or arch > 0 or grnd > 0 or ugrnd > 0):
            continue
        nm = (b.get("dongName") or b.get("buildingName") or "").strip()
        floor_rows = _fintate_floors(detail, b)
        apr = _fintate_ymd(b.get("approvalDate"))
        hh = _pick_household_count(b)
        pk = _pick_parking_count(b)
        rows.append({
            "idx": idx,
            "name": nm or (str(len(rows) + 1) + "동"),
            "main_annex": (b.get("mainAnnex") or "").strip() or "주건축물",
            "main_purps": b.get("mainUse") or "",
            "etc_purps": b.get("useEtc") or "",
            "strct": b.get("structure") or "",
            "total_area": round(tot, 2),
            "arch_area": round(arch, 2),
            "grnd_flr": grnd,
            "ugrnd_flr": ugrnd,
            "use_apr_day": apr,
            "approval_year": int(apr[:4]) if len(apr) == 8 else None,
            "hhld_cnt": hh,
            "parking_cnt": pk,
            "floors": floor_rows,
        })
    rows.sort(key=lambda r: (0 if r["main_annex"] != "부속건축물" else 1, -r["total_area"], r["idx"]))
    out = []
    for i, r in enumerate(rows):
        r.pop("idx", None)
        # 이름이 겹치면 뒤에 번호를 붙여 구분한다
        base = r["name"]
        used = {x["name"] for x in out}
        if base in used:
            k = 2
            while (base + " " + str(k)) in used:
                k += 1
            r["name"] = base + " " + str(k)
        r["order"] = i + 1
        out.append(r)
    return out


def _fintate_building_to_fields(detail, pnu, query="", resolved_addr=""):
    """핀테이트 필지 상세 → 로컬 건축물대장 building dict와 같은 모양(대표 주건축물 1동).
    [2027.01.01.18] .84 6번 — 통건물 다동(2동 이상) 전부: dongs 목록 + 필지 전체 합산(total_area_sum · arch_area_sum).
    대표 1동 호환 필드(tot_area · arch_area 등)는 그대로 유지해 기존 단동 로직이 깨지지 않게 한다."""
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
    _bpi = _building_parking_info(b)
    # [2027.01.01.18] .84 6번 — 다동(2동 이상) 현황 + 필지 전체 합산(건폐율·용적률·철거비 기준)
    _dongs = _fintate_dongs(detail)
    _tot_sum = round(sum(float(x.get("total_area") or 0) for x in _dongs), 2) if _dongs else 0.0
    _arch_sum = round(sum(float(x.get("arch_area") or 0) for x in _dongs), 2) if _dongs else 0.0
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
        "hhld_cnt": _bpi["hhld_cnt"],
        "parking_cnt": _bpi["parking_cnt"],
        "approval_year": int(apr[:4]) if len(apr) == 8 else None,
        "use_apr_day": apr,
        "floor_uses": floor_uses,
        "dong_name": b.get("dongName") or "",
        "regstr_kind": str(b.get("ledgerKind") or "").strip(),
        "source": FINTATE_BUILDING_SOURCE,
        "dongs": _dongs,
        "dong_count": len(_dongs),
        "total_area_sum": _tot_sum,
        "arch_area_sum": _arch_sum,
    }


def _fintate_building_note(detail):
    mains = _fintate_main_buildings(detail)
    if len(mains) > 1:
        picked = _fintate_pick_building(detail) or {}
        nm = (picked.get("buildingName") or picked.get("useEtc") or picked.get("mainUse") or "").strip()
        return (
            FINTATE_BUILDING_NOTE
            + f" 이 필지에는 주건축물이 {len(mains)}동 있어, 그중 공동주택·연면적 최대 기준 1동{('(' + nm + ')') if nm else ''} 기준으로 표시합니다."
        )
    return FINTATE_BUILDING_NOTE


# 건축 인허가 이력(건축HUB) 헬퍼는 building_api.py (2026.12.27.5 2단계 분리)


CM_BUILDING_URL = "https://www.conmarket.net/api/recommendations/lots/current-building"
CM_BUILDING_TTL = 24 * 3600
CM_BUILDING_SOURCE = "콘마켓 건축물 요약 (공적 대장과 차이 가능)"
CM_BUILDING_NOTE = (
    "콘마켓 공개 API의 건축물 요약입니다. 국토교통부 건축물대장 원본과 면적·사용승인 연도·주차대수 등이 "
    "다를 수 있으니 참고로만 보세요. 색인된 지역은 국토교통부 건축물대장을 우선 씁니다."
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
        "hhld_cnt": _pick_household_count(d),
        "parking_cnt": _pick_parking_count(d),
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


_SAN_JIBUN_RE = re.compile(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*산\s*\d")


def _is_san_jibun_text(text: str) -> bool:
    """주소 문자열의 지번이 산(임야) 필지인지 — 예: '사직동 산 14', '사직동 산22-6번지'."""
    return bool(_SAN_JIBUN_RE.search(str(text or "")))


def _pnu_jibun_matches(pnu, jibun, san=False) -> bool:
    """19자리 PNU의 번지·산 구분이 주소 지번과 같은지."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit() and jibun):
        return False
    try:
        bun = str(int(pnu[11:15]))
        ji = str(int(pnu[15:19]))
    except Exception:
        return False
    jb = f"{bun}-{ji}" if ji != "0" else bun
    return jb == str(jibun) and (pnu[10] == "2") == bool(san)


def _reconcile_pnu_with_jibun(pnu, jibun, san=False):
    """[2026.12.28.2] 지오코딩이 돌려준 PNU가 주소의 지번과 다르면 같은 법정동 코드·산 구분으로 번지만 바꿔 바로잡는다.

    예: '대구 수성구 범어동 665-3' 조회에 이웃 678-3(대구동산초학교) PNU가 내려와
        다른 필지의 건축물대장·토지이음이 붙던 문제. 주소 글자가 우선이다.
    """
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return pnu
    if not jibun:
        return pnu
    if _pnu_jibun_matches(pnu, jibun, san):
        return pnu
    parts = str(jibun).split("-")
    bun = parts[0].zfill(4) if parts and parts[0].isdigit() else ""
    ji = (parts[1] if len(parts) > 1 else "0").zfill(4)
    if not (bun.isdigit() and ji.isdigit()):
        return pnu
    return f"{pnu[:10]}{'2' if san else '1'}{bun}{ji}"


def _bldg_floor_summary_from_siblings(building, matches):
    """[2027.01.02.4] .91 1번 — 대표 건축물의 지상/지하 층수가 0이면 같은 필지 표제부(동별)에서 최고 층수를 채운다.

    아파트 단지(사직동 1041 등)는 대표 행으로 연면적이 가장 큰 총괄표제부(지상 0층·지하 3층)가 잡혀
    `건축물 대장 요약`의 규모·층수가 `지하3층 / 지상 0층`으로 표시됐다. 같은 지번의 표제부 행들을
    모두 살펴 지상·지하 최고 층수를 메운다(이미 값이 있는 행·층수가 더 큰 행은 그대로 둔다)."""
    if not building or not matches or len(matches) < 2:
        return building

    def _lv(v):
        try:
            return max(0, int(float(v or 0)))
        except Exception:
            return 0

    cur_g = _lv(building.get("grnd_flr"))
    cur_u = _lv(building.get("ugrnd_flr"))
    # 지상 층수가 이미 있는 대표 건축물은 건드리지 않는다(기존 값 유지 — 93-8 등 부작용 0)
    if cur_g > 0:
        return building
    best_g, best_u = cur_g, cur_u
    for m in matches:
        if m is building:
            continue
        best_g = max(best_g, _lv(m.get("grnd_flr")))
        best_u = max(best_u, _lv(m.get("ugrnd_flr")))
    if best_g == cur_g:
        return building
    out = dict(building)
    out["grnd_flr"] = best_g
    out["ugrnd_flr"] = best_u
    out["floors_from_dongs"] = True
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
    # [2026.12.28] extract_jibun 은 '산'을 떼어 내므로 산 필지(사직동 산 14)와 같은 번지의
    # 일반 필지(사직동 14 삼익아파트)가 같은 지번 키가 된다 → 주소의 산 여부로 한 번 더 거른다.
    q_san = _is_san_jibun_text(query) or _is_san_jibun_text(resolved_addr)
    building = None
    if jkey:
        matches = [b for b in scoped_blds
                   if b.get("jibun_key") == jkey
                   and _is_san_jibun_text(b.get("plat_plc") or b.get("new_plat_plc")) == q_san]
        if matches:
            matches.sort(key=lambda x: x.get("tot_area") or 0, reverse=True)
            building = _bldg_floor_summary_from_siblings(matches[0], matches)

    if not building and not q_san:
        clean_q = re.sub(r"부산광역시|경상남도|양산시|동래구|[가-힣0-9]+(?:동|읍|면)" + _DONG_GA, "", query or "").strip()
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

    mp_raw = (building or {}).get("main_purps") or ""
    prop_kind = classify_main_purps(mp_raw)
    prop_basis = f"건축물대장 주용도({mp_raw})" if (prop_kind and mp_raw) else ""
    # [2026.12.28.2] 학교 건물(교육연구시설 + 건물명 초·중·고·대학교)은 상업·업무로 단정하지 않는다.
    if prop_kind == "상업·업무" and _is_school_building(building):
        prop_kind = "기타"
        prop_basis = f"건축물대장 주용도({mp_raw or '교육연구시설'}) · 학교 건물"
    if not prop_kind and base_exact:
        kinds = {t.get("kind") for t in base_exact if t.get("kind")}
        if len(kinds) == 1:
            prop_kind = next(iter(kinds))
            prop_basis = "같은 필지 실거래 유형 기준"
    if not prop_kind and building and "아파트" in ((building.get("bld_nm") or "")):
        prop_kind = "아파트"
        prop_basis = f"건물명({building.get('bld_nm')}) 기준"
    if not prop_kind and hint_kind:
        prop_kind = hint_kind
        prop_basis = "검색 힌트 기준"
    # [2026.12.31.6] .52 5번 — 건축물대장이 비어 VWorld 건물통합정보로 확인한 공공·특수 건물
    #   (부산광역시청 연산동 1000 등)은 상업·업무나 토지(나대지)로 단정하지 않는다.
    if building and building.get("has_vworld_building") and building.get("is_public_special"):
        prop_kind = "기타"
        prop_basis = "VWorld 건물통합정보(공공·특수건물 · 건축물대장 미조회)"
    if building and building.get("has_vworld_building") and not prop_kind:
        prop_kind = "상업·업무"
        prop_basis = "VWorld 건물통합정보(건물 확인 · 건축물대장 미조회)"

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
        "basis": prop_basis,
        # [2026.12.29.5] 전체 DB 통계(excluded_cancelled = 474건) 노출 제거 — 해제·취소 건수는 필지별 추정시세 비교사례로 계산한다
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
_SAJIK_POINTS_LOCK = threading.Lock()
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
        m = re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", jibun)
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


# ── [2027.01.02.4] .91 4번 — 매물관리 자체 주소 검색 창(도로명·지번·건물명 → 도로명주소 + 지번주소 + 우편번호) ──
#   카카오(다음) 우편번호 위젯(postcode.v2.js)을 쓰지 않고, 서버에서 카카오 로컬 REST를 호출해
#   같은 정보(도로명·지번·건물명·우편번호 5자리 zone_no·좌표)를 돌려준다. 결과는 10분 캐시.
ADDR_SEARCH_TTL_SEC = 600
ADDR_SEARCH_EMPTY_TTL_SEC = 45
ADDR_SEARCH_MAX = 12
ADDR_SEARCH_KEYWORD_MAX = 4


def _kakao_local_json(path, params, timeout=4.0):
    """카카오 로컬 REST GET → dict(실패·키없음→None)."""
    if not KAKAO_REST_API_KEY:
        return None
    try:
        r = requests.get(
            "https://dapi.kakao.com" + path, params=params,
            headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}"}, timeout=timeout,
        )
        if r.status_code != 200:
            return None
        j = r.json()
        return j if isinstance(j, dict) else None
    except Exception:
        return None


def _addr_search_result(road, jibun, zone, building, lat, lng, kind, place_name=""):
    road = str(road or "").strip()
    jibun = str(jibun or "").strip()
    building = str(building or "").strip()
    if not road and not jibun:
        return None
    return {
        "type": kind or ("road" if road else "jibun"),
        "placeName": str(place_name or "").strip(),
        "road": road, "jibun": jibun,
        "roadAddress": road, "jibunAddress": jibun,
        "buildingName": building,
        "zonecode": str(zone or "").strip(),
        "userSelectedType": "R" if road else "J",
        "lat": lat, "lng": lng,
    }


def _addr_search_from_address_doc(d):
    """카카오 주소검색(address.json) 문서 1건 → 결과 1건."""
    ra = d.get("road_address") if isinstance(d.get("road_address"), dict) else {}
    ja = d.get("address") if isinstance(d.get("address"), dict) else {}
    atype = str(d.get("address_type") or "")
    name = str(d.get("address_name") or "").strip()
    road = str(ra.get("address_name") or "").strip()
    jibun = str(ja.get("address_name") or "").strip()
    if not road and atype in ("ROAD_ADDR", "ROAD"):
        road = name
    if not jibun and atype in ("REGION_ADDR", "REGION"):
        jibun = name
    try:
        lat, lng = round(float(d.get("y")), 6), round(float(d.get("x")), 6)
    except Exception:
        lat, lng = None, None
    return _addr_search_result(road, jibun, ra.get("zone_no"), ra.get("building_name"), lat, lng, "road" if road else "jibun")


def _addr_search_from_place_doc(d):
    """카카오 키워드(장소)검색 문서 1건(건물명 검색) → 결과 1건. 우편번호는 좌표 역지오코딩으로 보충."""
    road = str(d.get("road_address_name") or "").strip()
    jibun = str(d.get("address_name") or "").strip()
    try:
        lat, lng = round(float(d.get("y")), 6), round(float(d.get("x")), 6)
    except Exception:
        lat, lng = None, None
    zone = ""
    if lat is not None and lng is not None:
        c = _kakao_local_json("/v2/local/geo/coord2address.json", {"x": lng, "y": lat, "input_coord": "WGS84"}, timeout=3.0)
        docs = (c or {}).get("documents") or []
        if docs and isinstance(docs[0], dict):
            cra = docs[0].get("road_address") if isinstance(docs[0].get("road_address"), dict) else {}
            cja = docs[0].get("address") if isinstance(docs[0].get("address"), dict) else {}
            zone = str(cra.get("zone_no") or "").strip()
            if not road:
                road = str(cra.get("address_name") or "").strip()
            if not jibun:
                jibun = str(cja.get("address_name") or "").strip()
    res = _addr_search_result(road, jibun, zone, d.get("place_name"), lat, lng, "place", d.get("place_name"))
    if res:
        res["category"] = str(d.get("category_name") or "").strip()
    return res


def _address_search_payload(q):
    """도로명·지번·건물명 검색 → [{road, jibun, zonecode, buildingName, lat, lng, type}] (10분 캐시)."""
    q = re.sub(r"\s+", " ", str(q or "").strip())
    if len(q) < 2:
        return {"ok": True, "q": q, "count": 0, "results": [], "configured": True}
    if not KAKAO_REST_API_KEY:
        return {"ok": False, "q": q, "count": 0, "results": [], "configured": False,
                "error": "주소 검색 서비스가 지금은 설정되어 있지 않습니다."}
    ck = "addr_search:v1:" + q
    hit = _cache_read(ck, ADDR_SEARCH_TTL_SEC)
    if isinstance(hit, dict) and isinstance(hit.get("results"), list):
        return hit
    if _cache_read(ck + ":empty", ADDR_SEARCH_EMPTY_TTL_SEC) is not None:
        return {"ok": True, "q": q, "count": 0, "results": [], "configured": True}
    addr_docs, kw_docs = [], []
    try:
        with ThreadPoolExecutor(max_workers=2) as ex:
            f_addr = ex.submit(_kakao_local_json, "/v2/local/search/address.json", {"query": q, "size": 10})
            f_kw = ex.submit(_kakao_local_json, "/v2/local/search/keyword.json", {"query": q, "size": ADDR_SEARCH_KEYWORD_MAX + 1})
            try:
                addr_docs = ((f_addr.result(timeout=6.0) or {}).get("documents") or [])
            except Exception:
                addr_docs = []
            try:
                kw_docs = ((f_kw.result(timeout=6.0) or {}).get("documents") or [])
            except Exception:
                kw_docs = []
    except Exception:
        pass
    results, seen = [], set()

    def _add(r):
        if not r:
            return
        key = (r.get("road") or "") + "|" + (r.get("jibun") or "") + "|" + (r.get("buildingName") or "")
        if key in seen:
            return
        seen.add(key)
        results.append(r)

    for d in addr_docs:
        if isinstance(d, dict):
            _add(_addr_search_from_address_doc(d))
    kw_added = 0
    for d in kw_docs:
        if not isinstance(d, dict):
            continue
        # 주소검색에 이미 있는 도로명·지번은 건물명 검색 결과로 중복 추가하지 않는다
        rd = str(d.get("road_address_name") or "").strip()
        jb = str(d.get("address_name") or "").strip()
        if rd and any((x.get("road") == rd and x.get("jibun") == jb) for x in results):
            continue
        r = _addr_search_from_place_doc(d)
        if r and (r.get("road") or r.get("jibun")):
            _add(r)
            kw_added += 1
        if kw_added >= ADDR_SEARCH_KEYWORD_MAX:
            break
    out = {"ok": True, "q": q, "count": len(results), "results": results[:ADDR_SEARCH_MAX], "configured": True}
    try:
        if results:
            _cache_write(ck, out)
        else:
            _cache_write(ck + ":empty", {"q": q})
    except Exception:
        pass
    return out


@app.get("/api/address_search")
def address_search():
    """[2027.01.02.4] .91 4번 — 매물관리 자체 주소 검색 창 백엔드(카카오 로컬 REST 서버사이드)."""
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify(ok=True, q="", count=0, results=[], configured=bool(KAKAO_REST_API_KEY))
    out = _address_search_payload(q)
    return jsonify(out), (200 if out.get("ok") else 503)


# 입지조건·비선호시설(카카오 Local) 헬퍼는 legal_api.py (2026.12.27.5 2단계 분리)


def _vworld_geocode(query: str, address_type: str = "PARCEL", timeout: float = 5):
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
            timeout=timeout,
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


def _sajik_points():
    """사직동 내장 지번좌표 사전(무키) — map.js(또는 이전 index.html)의 JIBUN_POINTS(861개)에서 한 번만 읽는다."""
    global _SAJIK_POINTS
    if _SAJIK_POINTS is None:
        with _SAJIK_POINTS_LOCK:
            if _SAJIK_POINTS is None:
                pts = {}
                try:
                    txt = ""
                    for fn in ("map.js", "index.html"):
                        p = os.path.join(BASE_DIR, fn)
                        if not os.path.exists(p):
                            continue
                        with open(p, "r", encoding="utf-8") as f:
                            txt = f.read()
                        if re.search(r"const\s+JIBUN_POINTS\s*=\s*(\[\[.*?\]\]);", txt, re.S):
                            break
                    m = re.search(r"const\s+JIBUN_POINTS\s*=\s*(\[\[.*?\]\]);", txt, re.S)
                    if m:
                        for row in json.loads(m.group(1)):
                            pts[_jibun_key(row[0])] = (float(row[1]), float(row[2]))
                except Exception:
                    pass
                _SAJIK_POINTS = pts
    return _SAJIK_POINTS


def _sajik_static_point(jibun: str):
    """사직동 지번의 내장 좌표(무키)."""
    return _sajik_points().get(_jibun_key(jibun))


_OTHER_REGION_WORDS = (
    "서울", "경기", "인천", "대구", "대전", "울산", "세종", "충북", "충남", "충청",
    "전북", "전남", "경북", "경남", "강원", "제주", "종로", "청주", "천안", "삼척",
)
_SAJIK_LOCAL_WORDS = ("사직동", "사직", "동래", "초읍", "부산진")


def _sajik_region_candidate(query: str):
    """'사직'·'사직동'처럼 번지 없이 사직동만 친 질의 — 내장 좌표 중심으로 '부산광역시 동래구 사직동' 지역 후보를 보탠다."""
    q = re.sub(r"\s+", " ", (query or "").strip())
    if not q or re.search(r"\d", q):
        return None
    if any(x in q for x in _OTHER_REGION_WORDS):
        return None
    probe = q.replace(" ", "")
    for pref in ("부산광역시", "부산", "동래구", "동래"):
        if probe.startswith(pref):
            probe = probe[len(pref):]
            break
    if not probe or not ("사직동".startswith(probe) or probe.startswith("사직동")):
        return None
    pts = _sajik_points()
    if not pts:
        return None
    lat = round(sum(p[0] for p in pts.values()) / len(pts), 6)
    lng = round(sum(p[1] for p in pts.values()) / len(pts), 6)
    return {
        "name": "사직동",
        "address": "부산광역시 동래구 사직동",
        "lat": lat,
        "lng": lng,
        "source": "사직동 내장 지번좌표",
        "category": "",
    }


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
    s = re.sub(r"((?:동|읍|면|리)(?:\d{1,2}가)?)\s*(산?\s*\d{1,4}(?:-\d{1,4})?)", r"\1 \2", s)
    s = re.sub(r"((?:시|군|구))([가-힣]+(?:동|읍|면|리)(?:\d{1,2}가)?)", r"\1 \2", s)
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
        m = re.search(r"(?:동|읍|면|리)(?:\d{1,2}가)?\s*산?(\d{1,4}(?:-\d{1,4})?)", a)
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
    row = None
    if not _is_cache_bypass():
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


# ── [2026.12.27.14] 주소검색창 실시간 자동완성 (/api/addr_suggest) ─────────────────────
#   · Kakao 주소·키워드 검색 + VWorld 지번/도로명 좌표 + 사직동 내장 좌표표를 병렬로 모은다.
#   · 무거운 /api/lookup(토지이음·건축물대장·실거래)은 절대 호출하지 않는다.
#   · 인메모리 캐시 TTL 10분 · 최대 500건 · 상위 8건만 반환.
ADDR_SUGGEST_TTL_SEC = 600
ADDR_SUGGEST_MAX = 500
ADDR_SUGGEST_LIMIT = 8
_ADDR_SUGGEST_CACHE = collections.OrderedDict()
_ADDR_SUGGEST_LOCK = threading.Lock()


def _addr_suggest_cache_get(key):
    now = time.time()
    with _ADDR_SUGGEST_LOCK:
        hit = _ADDR_SUGGEST_CACHE.get(key)
        if not hit:
            return None
        ts, payload = hit
        if now - ts > ADDR_SUGGEST_TTL_SEC:
            _ADDR_SUGGEST_CACHE.pop(key, None)
            return None
        _ADDR_SUGGEST_CACHE.move_to_end(key)
        return payload


def _addr_suggest_cache_put(key, payload):
    with _ADDR_SUGGEST_LOCK:
        _ADDR_SUGGEST_CACHE[key] = (time.time(), payload)
        _ADDR_SUGGEST_CACHE.move_to_end(key)
        while len(_ADDR_SUGGEST_CACHE) > ADDR_SUGGEST_MAX:
            _ADDR_SUGGEST_CACHE.popitem(last=False)


def _addr_suggest_norm(q):
    s = _normalize_lookup_query(q)
    return re.sub(r"\s+", " ", (s or "").strip())[:60]


def _addr_suggest_score(q, it):
    """질의와 가까운 순서 — 제목·주소가 질의로 시작하면 높게, 포함하면 가산."""
    qn = re.sub(r"\s+", "", q or "").lower()
    if not qn:
        return 0
    score = 0
    title = re.sub(r"\s+", "", str(it.get("title") or "")).lower()
    addr = re.sub(r"\s+", "", str(it.get("address") or "")).lower()
    name = re.sub(r"\s+", "", str(it.get("name") or "")).lower()
    # 장소(단지·건물명)는 제목 가중치를 낮추고 제목과 같은 name 은 중복 가산하지 않는다 — 2글자 질의('사직')에서 엉뚱한 지역 장소가 주소보다 위로 오지 않게
    tw = 2 if it.get("kind") == "장소" else 4
    name_sc = "" if (tw == 2 and name == title) else name
    for val, weight in ((title, tw), (name_sc, tw), (addr, 3)):
        if not val:
            continue
        if val == qn:
            score += weight * 3
        elif val.startswith(qn):
            score += weight * 2
        elif qn in val:
            score += weight
    for tok in re.split(r"\s+", (q or "").strip()):
        tl = tok.lower()
        if tl and (tl in title or tl in addr or tl in name):
            score += 1
    # 사용자의 활동 지역(부산 동래구 사직동 일대)을 우선 — 다른 지역명을 직접 친 질의가 아니면 부산 결과를 위로
    q_raw = str(q or "")
    if not any(x in q_raw for x in _OTHER_REGION_WORDS):
        raw_addr = str(it.get("address") or "")
        if "부산" in raw_addr and any(k in raw_addr for k in _SAJIK_LOCAL_WORDS):
            score += 3
    return score


# [2026.12.27.15] 주소 표기 정규화 — 시도 약칭↔정식명 통일 · 괄호 부기 제거 · 번지/공백 제거
_SIDO_OLD_ALIAS = {
    "강원도": "강원특별자치도", "전라북도": "전북특별자치도", "제주도": "제주특별자치도",
    "충청북도": "충청북도", "충청남도": "충청남도", "경상북도": "경상북도", "경상남도": "경상남도", "전라남도": "전라남도",
}


def _addr_canon(s):
    """같은 주소를 가리키는 서로 다른 표기를 하나의 키로 만든다.
    예) '부산 동래구 사직동 98-8' == '부산광역시 동래구 사직동 98-8번지' == '부산광역시 동래구 사직동 98-8 (사직동)'. """
    t = str(s or "").strip().lower()
    if not t:
        return ""
    t = re.sub(r"\([^)]*\)", " ", t)          # '(사직동, 사직 쌍예가)' 같은 부기 제거
    t = re.sub(r"\s+", " ", t).strip()
    toks = t.split(" ")
    if toks:
        head = toks[0]
        # '부산' → '부산광역시', '서울' → '서울특별시', '경기' → '경기도' …
        for short, full in _SIDO_SHORT_FULL.items():
            if head == short or head == full.lower():
                toks[0] = full.lower()
                break
        else:
            for old, new in _SIDO_OLD_ALIAS.items():
                if head == old:
                    toks[0] = new.lower()
                    break
    t = " ".join(toks)
    t = re.sub(r"번지$", "", t)
    t = re.sub(r"\s+", "", t)
    t = re.sub(r"[·,]", "", t)
    # '098' 같은 선행 0 정리 (지번·도로명 번호)
    t = re.sub(r"(?<!\d)0+(\d)", r"\1", t)
    return t


def _addr_rep_score(it):
    """같은 주소의 여러 표기 중 화면에 남길 대표 항목 점수(높을수록 좋다)."""
    title = str(it.get("title") or "")
    s = 0
    if not re.search(r"\([^)]*\)", title):
        s += 2
    if any(title.startswith(x) for x in _SIDO_SHORT_FULL.values()):
        s += 2
    elif any(title.startswith(x) for x in _SIDO_SHORT_FULL.keys()):
        s += 1
    if it.get("lat") not in (None, "", 0) and it.get("lng") not in (None, "", 0):
        s += 1
    if it.get("kind") == "지번":
        s += 1
    return s


def _addr_suggest_dedupe(items, q=""):
    """[2026.12.27.15] 시도 표기 통일 + 괄호/번지/공백 제거 + PNU 정규화 키로 같은 주소는 1줄만.
    · 주소 항목(지번·도로명): 정규화 주소(또는 PNU)가 같으면 대표 표기 1개만 남긴다.
    · 장소 항목: 이름이 질의와 맞으면 유지, 같은 주소의 주소 항목이 이미 있으면 제거한다."""
    qn = re.sub(r"\s+", "", str(q or "")).lower()
    seen = {}
    out = []
    for it in items:
        kind = it.get("kind")
        addr = str(it.get("address") or "").strip()
        title = str(it.get("title") or "").strip()
        name = str(it.get("name") or "").strip()
        pnu = str(it.get("pnu") or "").strip()
        if kind == "장소":
            nm_flat = re.sub(r"\s+", "", name).lower()
            canon = _addr_canon(addr)
            name_hit = bool(nm_flat and qn and (nm_flat in qn or qn in nm_flat))
            pkey = "P|" + (canon or nm_flat) + "|" + nm_flat
            if pkey in seen:
                continue
            # 같은 주소의 주소 항목이 이미 있는데 장소 이름이 질의와 무관하면 숨긴다(같은 주소 1줄)
            if canon and not name_hit and (("A|" + canon) in seen or ("N|" + canon) in seen):
                continue
            seen[pkey] = it
            if canon:
                seen["N|" + canon] = it
            out.append(it)
            continue
        # 주소 항목 — PNU가 있으면 PNU를 우선 키로, 없으면 정규화 주소 키
        canon = _addr_canon(addr or title)
        keys = []
        if pnu:
            keys.append("U|" + pnu)
        keys.append("A|" + (canon or re.sub(r"\s+", "", title).lower()))
        prev = None
        for k in keys:
            v = seen.get(k)
            if v is not None and v in out:
                prev = v
                break
        if prev is None:
            for k in keys:
                seen[k] = it
            out.append(it)
        elif _addr_rep_score(it) > _addr_rep_score(prev):
            out[out.index(prev)] = it
            for k, v in list(seen.items()):
                if v is prev:
                    seen[k] = it
            for k in keys:
                seen[k] = it
    return out


# [2026.12.31.5] .51 — 3번: 주소 자동완성 부번(자번) 보조 — 카카오 결과가 0건이거나 본번까지만 친 입력일 때만 VWorld 1회 보조
_ADDR_SUGGEST_BUN_RE = re.compile(r"(?:동|읍|면|리)\s*(?:산\s*)?\d{1,4}$")
_ADDR_REGION_RE = re.compile(r"^\s*([가-힣]+(?:특별시|광역시|특별자치시|도))\s*([가-힣]+(?:시|군|구))?")
_ADDR_LAST_REGION = {"prefix": ""}


def _addr_suggest_region_prefix(q, fallback=False):
    m = _ADDR_REGION_RE.match(str(q or ""))
    if m:
        pref = (m.group(1) + (" " + m.group(2) if m.group(2) else "")).strip()
        if not fallback:
            _ADDR_LAST_REGION["prefix"] = pref
        return pref
    return (_ADDR_LAST_REGION.get("prefix") or "") if fallback else ""


def _addr_suggest_vw_needed(q, addr_list, kw_list):
    """VWorld 보조가 필요한 경우 — 카카오 주소·키워드 0건이거나 '동/읍/면/리 + 숫자'(부번 '-' 없음) 입력."""
    if not q:
        return ""
    if not addr_list and not kw_list:
        return "zero"
    if _ADDR_SUGGEST_BUN_RE.search(q):
        return "bun"
    return ""


def _addr_bun_sort_key(addr):
    """지번 주소의 본번·부번 숫자 정렬 키 — '용이동 662-12' → (662, 12). 본번만 있으면 부번 0."""
    m = re.search(r"(\d+)(?:\s*-\s*(\d+))?\s*(?:번지)?\s*$", str(addr or "").strip())
    if not m:
        return (999999, 999999)
    return (int(m.group(1)), int(m.group(2) or 0))


def _vworld_search_parcels(query, size=20, timeout=1.6):
    """[2026.12.31.6] .52 10번 — VWorld search API(카테고리 parcel)로 필지 부번 전체를 검색한다.
    getcoord 는 1건만 돌려주지만 search 는 '용이동 662' 처럼 본번까지 치면 662-1 ~ 662-12 부번을
    모두 돌려준다(콘마켓과 같은 방식). 반환: [{address, title, lat, lng}] (본번·부번 숫자순)."""
    if not VWORLD_API_KEY:
        return []
    q = str(query or "").strip()
    if not q:
        return []
    try:
        r = requests.get(
            "https://api.vworld.kr/req/search",
            params={
                "service": "search", "request": "search", "version": "2.0", "crs": "EPSG:4326",
                "size": max(1, min(50, int(size))), "page": 1, "query": q,
                "type": "address", "category": "parcel", "format": "json", "errorformat": "json",
                "key": VWORLD_API_KEY,
            },
            timeout=timeout,
        )
        if r.status_code != 200:
            return []
        d = r.json()
        resp = d.get("response") or {}
        if resp.get("status") != "OK":
            return []
        raw_items = ((resp.get("result") or {}).get("items") or [])
    except Exception:
        return []
    out = []
    seen = set()
    for it in raw_items:
        if not isinstance(it, dict):
            continue
        addr = it.get("address")
        parcel = ""
        if isinstance(addr, dict):
            parcel = str(addr.get("parcel") or "").strip()
        elif isinstance(addr, str):
            parcel = addr.strip()
        title = str(it.get("title") or parcel or "").strip()
        address = parcel or title
        if not address:
            continue
        key = _addr_canon(address)
        if key in seen:
            continue
        seen.add(key)
        pt = it.get("point") or {}
        try:
            lat = round(float(pt.get("y")), 6)
            lng = round(float(pt.get("x")), 6)
        except Exception:
            lat = None
            lng = None
        out.append({"address": address, "title": title or address, "lat": lat, "lng": lng, "source": "VWorld"})
    out.sort(key=lambda x: _addr_bun_sort_key(x.get("address")))
    return out


def _addr_suggest_vworld_fallback(q):
    """[2026.12.31.6] .52 10번 — 짧은 타임아웃(1.6초) 1회 보조 조회.
    VWorld search API(parcel)로 부번 전체(662-1 ~ 662-12)를 돌려주고, search 가 비면
    기존 getcoord 1건(refine)으로 폴백한다. 반환은 항상 리스트(최대 20건, 본번·부번 숫자순)."""
    if not VWORLD_API_KEY:
        return []
    short = str(q or "").strip()
    pref = _addr_suggest_region_prefix(short, fallback=True)
    qq = short if (not pref or short.startswith(pref)) else (pref + " " + short)
    try:
        hits = _vworld_search_parcels(qq, size=20, timeout=1.6)
    except Exception:
        hits = []
    # 같은 동의 다른 본번이 섞여 오면 질의의 본번과 일치하는 것만 남긴다(예: 용이동 662 → 662-x)
    bun = _ADDR_SUGGEST_BUN_RE.search(qq)
    if bun and hits:
        m_bun = re.search(r"(\d{1,4})\s*$", re.sub(r"\s+", " ", qq).strip())
        if m_bun:
            want_no = m_bun.group(1).lstrip("0") or "0"
            def _same_bun(addr):
                mm = re.search(r"(\d+)(?:\s*-\s*\d+)?\s*(?:번지)?\s*$", str(addr or "").strip())
                return bool(mm and (mm.group(1).lstrip("0") or "0") == want_no)
            filtered = [h for h in hits if _same_bun(h.get("address"))]
            if filtered:
                hits = filtered
    if hits:
        _addr_suggest_region_prefix(hits[0].get("address"))
        return hits[:20]
    try:
        g = _vworld_geocode(qq, "PARCEL", timeout=1.2)
    except Exception:
        g = None
    if g and g.get("address"):
        _addr_suggest_region_prefix(g.get("address"))
        return [g]
    return []


def _addr_suggest_build(q):
    """[2026.12.31.2] .48 — 카카오 주소·키워드 전용 고속 자동완성.
    타이핑 중에는 VWorld 지번/도로명 조회(_vworld_geocode)를 기다리지 않는다(응답이 메일 단위로 자주 늦어
    입력할 때마다 전체 대기시간을 좌우했다). VWorld 는 사용자가 엔터/선택으로 최종 조회(/api/lookup →
    _maps_geocode_kr)할 때 카카오에 좌표가 없는 경우에만 보조로 쓴다.
    사직동 내장 좌표표(_sajik_*)는 네트워크 없는 로컬 계산이라 그대로 함께 쓴다."""
    def _get(f):
        try:
            return f.result()
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=5) as ex:
        f_addr = ex.submit(_kakao_address_candidates, q, ADDR_SUGGEST_LIMIT)
        f_kw = ex.submit(_kakao_keyword_candidates, q, ADDR_SUGGEST_LIMIT)
        f_sj = ex.submit(_sajik_static_candidate, q)
        f_sr = ex.submit(_sajik_road_candidate, q)
        f_rg = ex.submit(_sajik_region_candidate, q)
        addr_list = _get(f_addr) or []
        kw_list = _get(f_kw) or []
        sj = _get(f_sj)
        sr = _get(f_sr)
        rg = _get(f_rg)

    items = []
    for it in addr_list:
        addr = str(it.get("address") or "").strip()
        if not addr:
            continue
        cat = str(it.get("category") or "")
        kind = "도로명" if cat in ("ROAD", "ROAD_ADDR") else "지번"
        items.append({
            "title": addr, "address": addr, "name": "", "kind": kind,
            "sub": f"{kind} 주소 · {it.get('source') or 'Kakao Map'}",
            "lat": it.get("lat"), "lng": it.get("lng"), "source": it.get("source") or "Kakao Map",
        })
    for it in kw_list:
        nm = str(it.get("name") or "").strip()
        addr = str(it.get("address") or "").strip()
        if not nm and not addr:
            continue
        items.append({
            "title": nm or addr, "address": addr or nm, "name": nm, "kind": "장소",
            "sub": "장소 · " + addr if addr and addr != nm else "장소 · 단지·건물명",
            "lat": it.get("lat"), "lng": it.get("lng"), "source": it.get("source") or "Kakao Map",
        })
    # [2026.12.31.2] .48 — 타이핑 중 VWorld 지번/도로명 후보 항목 제거(최종 조회 _maps_geocode_kr 에서만 보조 사용)
    for c, kind in ((sj, "지번"), (sr, "도로명"), (rg, "지번")):
        if not isinstance(c, dict):
            continue
        addr = str(c.get("address") or "").strip()
        if not addr:
            continue
        cname = str(c.get("name") or "")
        if kind == "지번":
            ctitle = addr
        elif c.get("source") == "사직동 내장 지번좌표(도로명 연결)":
            ctitle = "부산광역시 동래구 " + re.sub(r"^([가-힣]+(?:로|길))(\d)", r"\1 \2", cname)
        else:
            ctitle = cname or addr
        items.append({
            "title": ctitle,
            "address": addr, "name": cname, "kind": kind,
            "sub": f"{kind} 주소 · 사직동 내장 지번좌표", "lat": c.get("lat"), "lng": c.get("lng"),
            "source": "사직동 내장 지번좌표",
        })
    # [2026.12.31.6] .52 10번 — 카카오 0건 또는 본번까지만 친 입력('용이동 662')이면
    #   VWorld search API(category=parcel · size=20)로 부번 전체(662-1 ~ 662-12)를 후보로 붙인다.
    #   (콘마켓과 같은 방식 · 평소 타이핑은 기존 카카오 전용 그대로)
    _vw_kind = _addr_suggest_vw_needed(q, addr_list, kw_list)
    _vw_hits = []
    if _vw_kind:
        try:
            _vw_hits = _addr_suggest_vworld_fallback(q) or []
        except Exception:
            _vw_hits = []
        for _vw_hit in _vw_hits:
            if not isinstance(_vw_hit, dict):
                continue
            _vw_addr = str(_vw_hit.get("address") or "").strip()
            if not _vw_addr:
                continue
            items.append({
                "title": _vw_addr, "address": _vw_addr, "name": "", "kind": "지번",
                "sub": "지번 주소 · VWorld 부번 목록",
                "lat": _vw_hit.get("lat"), "lng": _vw_hit.get("lng"), "source": "VWorld",
                "_bun": _addr_bun_sort_key(_vw_addr),
            })
    # 성공한 카카오 주소의 시·도+시·군·구 접두어를 기억(다음 부번 보조 조회에 사용, 1회 호출 유지)
    for _it in addr_list:
        _a = str(_it.get("address") or "")
        if _ADDR_REGION_RE.match(_a):
            _addr_suggest_region_prefix(_a)
            break
    items = _addr_suggest_dedupe(items, q)
    # 관련도 높은 순(동점이면 지번·도로명 주소를 장소보다 앞에) · VWorld 부번 후보는 본번·부번 숫자순
    kind_rank = {"지번": 0, "도로명": 1, "장소": 2}
    def _sort_key(x):
        bun = x.get("_bun")
        if bun is None and x.get("source") == "VWorld":
            bun = _addr_bun_sort_key(x.get("address"))
        sc = _addr_suggest_score(q, x)
        if _vw_kind and x.get("source") == "VWorld":
            sc += 50  # 본번만 친 입력의 VWorld 부번 목록을 최상단에 숫자순으로
        return (-sc, kind_rank.get(x.get("kind"), 3), bun or (0, 0))
    items.sort(key=_sort_key)
    _limit = ADDR_SUGGEST_LIMIT
    if _vw_kind and _vw_hits:
        _limit = max(ADDR_SUGGEST_LIMIT, min(20, sum(1 for x in items if x.get("source") == "VWorld")))
    for _x in items:
        _x.pop("_bun", None)
    return items[:_limit]


@app.get("/api/addr_suggest")
def api_addr_suggest():
    """[2026.12.27.14] 주소 검색창 실시간 자동완성 — 초경량(계산·실거래 조회 없음)."""
    raw_q = (request.args.get("q") or "").strip()
    q = _addr_suggest_norm(raw_q)
    if len(q) < 2:
        return jsonify({"ok": True, "q": raw_q, "items": [], "cached": False, "ms": 0})
    t0 = time.time()
    hit = _addr_suggest_cache_get(q)
    if hit is not None:
        return jsonify({"ok": True, "q": raw_q, "items": hit, "cached": True,
                        "ms": round((time.time() - t0) * 1000, 1)})
    items = _addr_suggest_build(q)
    _addr_suggest_cache_put(q, items)
    return jsonify({"ok": True, "q": raw_q, "items": items, "cached": False,
                    "ms": round((time.time() - t0) * 1000, 1)})


@app.get("/")
def root_page():
    addr = (request.args.get("addr") or "").strip()
    if addr:
        return redirect("/map?addr=" + urllib.parse.quote(addr))
    return send_from_directory(BASE_DIR, "manager.html")


@app.get("/map")
@app.get("/index.html")
def index_page():
    # [2026.12.28.1] 매물분석(/map)은 로그인 필수 — 미인증 요청은 / 로그인 화면으로 보내고 로그인 후 ?next= 로 복귀
    _u, err = _require_login()
    if err:
        nxt = request.full_path.rstrip("?") or "/map"
        return redirect("/?next=" + urllib.parse.quote(nxt, safe=""))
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


# ── [2026.12.27.4] 1단계 소스 정리: 인라인 <style> → 외부 CSS(map.css · manager.css) ──────
@app.get("/map.css")
def map_css():
    resp = make_response(send_from_directory(BASE_DIR, "map.css", mimetype="text/css"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/manager.css")
def manager_css():
    resp = make_response(send_from_directory(BASE_DIR, "manager.css", mimetype="text/css"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.28.3] 공통 모달 CSS (매물분석 · 매물관리 · 관리자 공통) ─────────────────────────
@app.get("/common_modal.css")
def common_modal_css():
    resp = make_response(send_from_directory(BASE_DIR, "common_modal.css", mimetype="text/css"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.27.5] 2단계 소스 정리: 인라인 <script> → 외부 JS(map.js · manager.js) ──────
@app.get("/map.js")
def map_js():
    resp = make_response(send_from_directory(BASE_DIR, "map.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/manager.js")
def manager_js():
    resp = make_response(send_from_directory(BASE_DIR, "manager.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.27.12] 등기부등본 공통 UI 모듈(매물분석 4곳 + 매물관리 매물 상세 공용) ────────────
@app.get("/registry_ui.js")
def registry_ui_js():
    resp = make_response(send_from_directory(BASE_DIR, "registry_ui.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/registry_ui.css")
def registry_ui_css():
    resp = make_response(send_from_directory(BASE_DIR, "registry_ui.css", mimetype="text/css"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.28.1] PPT형 PDF 분석 리포트 공통 모듈(매물분석 /map · 매물관리 /manager 공용) ──────────
@app.get("/report_ui.js")
def report_ui_js():
    resp = make_response(send_from_directory(BASE_DIR, "report_ui.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/report_ui.css")
def report_ui_css():
    resp = make_response(send_from_directory(BASE_DIR, "report_ui.css", mimetype="text/css"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.29.2] 분석 · 사업성 · 리포트 통합 모듈(매물분석 전용) + 로컬 Three.js 번들 ──
@app.get("/common_modal.js")
def common_modal_js():
    resp = make_response(send_from_directory(BASE_DIR, "common_modal.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/deck_ui.js")
def deck_ui_js():
    resp = make_response(send_from_directory(BASE_DIR, "deck_ui.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/deck_ui.css")
def deck_ui_css():
    resp = make_response(send_from_directory(BASE_DIR, "deck_ui.css", mimetype="text/css"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.31.6] .52 공통 모듈(modules/*.js) — 매물분석 · 매물관리 · 사업성 분석 공용 ──
#   · bibi_shared.js(포맷터 · 일조권 · 건축물대장 파싱 · 합계 4칸 · 툴팁 리사이저)
#   · pilotis_capacity.js · sale_value_estimator.js · remodel_model.js · alternative_comparer.js
@app.get("/modules/<path:filename>")
def modules_file(filename):
    if not re.fullmatch(r"[A-Za-z0-9_.-]+\.js", filename or ""):
        return Response("not found", status=404, mimetype="text/plain")
    mod_dir = os.path.join(BASE_DIR, "modules")
    if not os.path.isfile(os.path.join(mod_dir, filename)):
        return Response("not found", status=404, mimetype="text/plain")
    resp = make_response(send_from_directory(mod_dir, filename, mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/vendor/<path:filename>")
def vendor_file(filename):
    """[2026.12.29.2] 무료 3D 매스 뷰어용 로컬 벤더(Three.js, MIT) — 외부 CDN 없이 서빙."""
    vendor_dir = os.path.join(BASE_DIR, "vendor")
    resp = make_response(send_from_directory(vendor_dir, filename, mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "public, max-age=86400"
    return resp


# ── [2026.12.29.6] 전역 런타임 설정(/api/config) 동기화 공통 헬퍼(매물분석 · 매물관리 · 관리자 공용) ──
@app.get("/bibi_config.js")
def bibi_config_js():
    resp = make_response(send_from_directory(BASE_DIR, "bibi_config.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.27.12] 비비맵 무료 도움말 챗봇(매물분석 · 매물관리 공용) ──────────────────────────
@app.get("/help_bot.js")
def help_bot_js():
    resp = make_response(send_from_directory(BASE_DIR, "help_bot.js", mimetype="application/javascript"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/help_bot.css")
def help_bot_css():
    resp = make_response(send_from_directory(BASE_DIR, "help_bot.css", mimetype="text/css"))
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


# [2026.12.29.9] 앱 버전 표기(정적 자산 캐시버스터 ?v=2026.12.29.9 와 일치)
APP_VERSION = "2027.01.02.11"
# [2027.01.01.17] .83 1번 — 물건 유형 분류 규칙 버전. SWR(조회 결과) 캐시 항목은 이 값이 다르면 미스 처리해
#   분류 규칙 변경(자동차 → 공장·창고) 전에 저장된 옛 prop_kind 응답을 재사용하지 않는다.
CLASSIFIER_VERSION = "2027.01.02.11"


@app.get("/healthz")
def healthz():
    return jsonify(ok=True)


# ── [2026.12.27.7] 앱 아이콘 · 파비콘 · PWA 매니페스트 정적 서빙 ───────────────────
@app.get("/icons/<path:filename>")
def icon_file(filename):
    # icons/ 폴더의 png·ico만 허용하고 하루 캐시(HTML은 ?v=버전 쿼리로 버스팅)
    if not re.fullmatch(r"[A-Za-z0-9_.-]+\.(png|ico)", filename or ""):
        return Response("not found", status=404, mimetype="text/plain")
    icons_dir = os.path.join(BASE_DIR, "icons")
    if not os.path.isfile(os.path.join(icons_dir, filename)):
        return Response("not found", status=404, mimetype="text/plain")
    mimetype = "image/x-icon" if filename.lower().endswith(".ico") else "image/png"
    resp = make_response(send_from_directory(icons_dir, filename, mimetype=mimetype))
    resp.headers["Cache-Control"] = "public, max-age=86400"
    return resp


@app.get("/manifest.json")
@app.get("/manifest.webmanifest")
def manifest_file():
    resp = make_response(send_from_directory(BASE_DIR, "manifest.json", mimetype="application/manifest+json"))
    resp.headers["Cache-Control"] = "public, max-age=86400"
    return resp


@app.get("/favicon.ico")
def favicon():
    resp = make_response(send_from_directory(os.path.join(BASE_DIR, "icons"), "favicon.ico", mimetype="image/x-icon"))
    resp.headers["Cache-Control"] = "public, max-age=86400"
    return resp


@app.get("/api/load")
def load():
    return jsonify(ok=True, has_public_api_key=True)


# ── [2026.12.31.2] .48 — 전국 지자체 주차장 조례 별표 사전(data/parking_ordinances.json) 공개 서빙 ──
#   · 법제처 원본 별표(.hwp)에서 추출한 공개 조례 수치만 담은 정적 JSON(개인정보 없음). 사업성 분석 화면이 읽는다.
@app.get("/data/parking_ordinances.json")
def parking_ordinances_file():
    resp = make_response(send_from_directory(os.path.join(BASE_DIR, "data"), "parking_ordinances.json", mimetype="application/json"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2027.01.01.1] .67 — 지자체 건축 조례(대지 안의 공지·일조권 거리) 사전 공개 서빙 ──
#   · data/building_ordinances.json — 법제처 원문 확인값만 수록(D6 감사 결과). 개인정보 없음.
@app.get("/data/building_ordinances.json")
def building_ordinances_file():
    resp = make_response(send_from_directory(os.path.join(BASE_DIR, "data"), "building_ordinances.json", mimetype="application/json"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2027.01.01.5] .71 — 전국 시·도 주택 중개보수 조례(법제처 현행 시행본) 사전 공개 서빙 ──
#   · data/broker_fee_ordinances.json — 공인중개사법 시행규칙 제20조 + 시·도 조례 별표. 개인정보 없음.
@app.get("/data/broker_fee_ordinances.json")
def broker_fee_ordinances_file():
    resp = make_response(send_from_directory(os.path.join(BASE_DIR, "data"), "broker_fee_ordinances.json", mimetype="application/json"))
    resp.headers["Cache-Control"] = "no-cache"
    return resp


# ── [2026.12.28.7] 전역 앱 설정(app_settings) — 관리자 콘솔의 따라하기(BibiTour) 노출 ON/OFF ──
#   · 기본값 OFF: 관리자가 /admin 에서 켜기 전까지 일반 사용자에게 ▶ 따라하기 버튼·첫 방문 자동 투어를 노출하지 않는다.
#   · Supabase(app_settings 테이블) 우선, 테이블이 없으면 SQLite 폴백(재배포 전 임시) —
#     supabase_schema.sql 의 app_settings DDL 을 한 번 실행하면 재배포·재기동에도 영구 보존된다.
_APP_SETTINGS_CACHE = {}
_APP_SETTINGS_LOCK = threading.Lock()
_APP_SETTINGS_SUPABASE_MISSING = False
_APP_SETTINGS_TTL_SEC = 10.0


def _app_settings_supabase_mode():
    return bool(supabase_store.is_enabled()) and not _APP_SETTINGS_SUPABASE_MISSING


def _app_settings_table_missing(msg: str) -> bool:
    return (
        ("PGRST205" in msg) or ("(404)" in msg)
        or ("Could not find the table" in msg)
        or ("app_settings" in msg and "does not exist" in msg)
    )


def _app_setting_get(key, default=""):
    """전역 설정 값 읽기(10초 캐시). Supabase 테이블이 없으면 SQLite 로 안전하게 폴백한다."""
    global _APP_SETTINGS_SUPABASE_MISSING
    key = str(key or "").strip()
    if not key:
        return default
    now = time.time()
    with _APP_SETTINGS_LOCK:
        hit = _APP_SETTINGS_CACHE.get(key)
        if hit and (now - hit[0]) < _APP_SETTINGS_TTL_SEC:
            return hit[1]
    val = None
    found = False
    if _app_settings_supabase_mode():
        try:
            val = supabase_store.get_app_setting(key, None)
            found = val is not None
        except Exception as e:  # noqa: BLE001
            if _app_settings_table_missing(str(e)):
                _APP_SETTINGS_SUPABASE_MISSING = True
                try:
                    app.logger.warning("[app_settings] Supabase app_settings 테이블 없음 → SQLite 폴백. supabase_schema.sql 의 app_settings DDL 을 실행해 주세요.")
                except Exception:
                    pass
            found = False
    if not found and not _app_settings_supabase_mode():
        try:
            conn = auth_db.get_db()
            try:
                row = conn.execute("SELECT v FROM app_settings WHERE k = ?", (key,)).fetchone()
                if row is not None:
                    val = row[0]
                    found = True
            finally:
                conn.close()
        except Exception:
            found = False
    if not found:
        return default
    with _APP_SETTINGS_LOCK:
        _APP_SETTINGS_CACHE[key] = (time.time(), str(val))
    return str(val)


def _app_setting_set(key, value):
    """전역 설정 저장 → (mode, ok). 저장 후 캐시를 비운다."""
    global _APP_SETTINGS_SUPABASE_MISSING
    key = str(key or "").strip()
    val = str(value)
    ok = False
    mode = "sqlite_fallback"
    if _app_settings_supabase_mode():
        try:
            ok = bool(supabase_store.set_app_setting(key, val))
            mode = "supabase"
        except Exception as e:  # noqa: BLE001
            if _app_settings_table_missing(str(e)):
                _APP_SETTINGS_SUPABASE_MISSING = True
            ok = False
    if not ok:
        mode = "sqlite_fallback"
        try:
            conn = auth_db.get_db()
            try:
                conn.execute(
                    "INSERT INTO app_settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
                    (key, val),
                )
                conn.commit()
                ok = True
            finally:
                conn.close()
        except Exception:
            ok = False
    with _APP_SETTINGS_LOCK:
        _APP_SETTINGS_CACHE.pop(key, None)
    return mode, ok


def _setting_truthy(v) -> bool:
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return bool(v)
    return str(v if v is not None else "").strip().lower() in ("1", "true", "yes", "on", "y", "켜기", "on ")


def _tour_enabled() -> bool:
    """[2026.12.28.7] 따라하기(BibiTour) 사용자 노출 여부 — 기본 OFF."""
    return _setting_truthy(_app_setting_get("tour_enabled", "0"))


def _app_settings_public():
    return {
        "tour_enabled": _tour_enabled(),
        "storage": ("supabase" if _app_settings_supabase_mode() else "sqlite_fallback"),
    }


@app.get("/api/config")
def api_config():
    """프론트엔드 런타임 설정. KAKAO_JS_KEY는 요청마다 환경변수에서 읽는다(하드코딩 금지).
    [2026.12.28.7] tour_enabled — 관리자 설정(기본 OFF). true 일 때만 ▶ 따라하기 버튼·자동 투어를 노출한다."""
    resp = jsonify(
        kakaoJsKey=(os.environ.get("KAKAO_JS_KEY") or "").strip(),
        tour_enabled=_tour_enabled(),
    )
    resp.headers["Cache-Control"] = "no-store"
    return resp


# ── [2026.12.27.12] 금감원 금융상품통합비교공시(금융상품한눈에) 주택담보대출 금리 ──────────
#   · 금감원 공개 API(getMortgageLoanProductsSearch) → 시중은행 주담대 상품·옵션 금리.
#   · FINLIFE_API_KEY 는 요청마다 환경변수에서만 읽고, 값은 응답·로그·캐시에 남기지 않는다.
#   · 출처 표시: 금감원 이용약관 제9조 제4항 — "금융감독원 금융상품통합비교공시(금융상품한눈에)".
#   · 6시간 메모리 캐시, 키 미설정·장애 시 오류 안내 또는 직전 성공 캐시(stale)로 안전 폴백.
FINLIFE_MORTGAGE_URL = "https://finlife.fss.or.kr/finlifeapi/mortgageLoanProductsSearch.json"
FINLIFE_MORTGAGE_TTL_SEC = 6 * 3600
FINLIFE_MORTGAGE_SOURCE = "금융감독원 금융상품통합비교공시(금융상품한눈에)"
FINLIFE_MORTGAGE_TOPGROUP = "020000"  # 은행권
_FINLIFE_MORTGAGE_CACHE = {"ts": 0.0, "data": None, "err_ts": 0.0, "err": ""}
_FINLIFE_MORTGAGE_LOCK = threading.Lock()


def _finlife_f(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except Exception:
        return None


def _finlife_mortgage_build(base_list, option_list, as_of, fetched_at):
    """금감원 baseList·optionList → 은행별·상품별 금리 목록 + 평균 요약."""
    base_by = {}
    for b in (base_list or []):
        if not isinstance(b, dict):
            continue
        key = (str(b.get("fin_co_no") or ""), str(b.get("fin_prdt_cd") or ""))
        base_by[key] = b
    products = []
    for o in (option_list or []):
        if not isinstance(o, dict):
            continue
        key = (str(o.get("fin_co_no") or ""), str(o.get("fin_prdt_cd") or ""))
        b = base_by.get(key) or {}
        amin, amax, aavg = _finlife_f(o.get("lend_rate_min")), _finlife_f(o.get("lend_rate_max")), _finlife_f(o.get("lend_rate_avg"))
        if aavg is None and amin is not None and amax is not None:
            aavg = (amin + amax) / 2.0
        if amin is None and aavg is not None:
            amin = aavg
        if amax is None and aavg is not None:
            amax = aavg
        if aavg is None and amin is None and amax is None:
            continue
        products.append({
            "kor_co_nm": str(b.get("kor_co_nm") or o.get("kor_co_nm") or "").strip(),
            "fin_co_no": key[0],
            "fin_prdt_cd": key[1],
            "fin_prdt_nm": str(b.get("fin_prdt_nm") or o.get("fin_prdt_nm") or "").strip(),
            "lend_rate_type_nm": str(o.get("lend_rate_type_nm") or "").strip(),
            "mrtg_type_nm": str(o.get("mrtg_type_nm") or "").strip(),
            "rpay_type_nm": str(o.get("rpay_type_nm") or "").strip(),
            "lend_rate_min": round(amin, 2) if amin is not None else None,
            "lend_rate_max": round(amax, 2) if amax is not None else None,
            "lend_rate_avg": round(aavg, 2) if aavg is not None else None,
            "loan_lmt": str(b.get("loan_lmt") or "").strip()[:160],
        })
    products.sort(key=lambda x: (x["lend_rate_avg"] if x["lend_rate_avg"] is not None else 999.0, x["kor_co_nm"], x["fin_prdt_nm"]))
    avgs = [p["lend_rate_avg"] for p in products if p["lend_rate_avg"] is not None]
    mins = [p["lend_rate_min"] for p in products if p["lend_rate_min"] is not None]
    maxs = [p["lend_rate_max"] for p in products if p["lend_rate_max"] is not None]
    summary = {
        "avg": round(sum(avgs) / len(avgs), 2) if avgs else None,
        "min": round(min(mins), 2) if mins else None,
        "max": round(max(maxs), 2) if maxs else None,
        "median": round(sorted(avgs)[len(avgs) // 2], 2) if avgs else None,
        "product_count": len({(p["fin_co_no"], p["fin_prdt_cd"]) for p in products}),
        "option_count": len(products),
    }
    by_bank = {}
    for p in products:
        nm = p["kor_co_nm"] or "은행명 미상"
        rec = by_bank.setdefault(nm, {"kor_co_nm": nm, "count": 0, "avgs": [], "mins": [], "maxs": []})
        rec["count"] += 1
        if p["lend_rate_avg"] is not None:
            rec["avgs"].append(p["lend_rate_avg"])
        if p["lend_rate_min"] is not None:
            rec["mins"].append(p["lend_rate_min"])
        if p["lend_rate_max"] is not None:
            rec["maxs"].append(p["lend_rate_max"])
    banks = []
    for rec in by_bank.values():
        banks.append({
            "kor_co_nm": rec["kor_co_nm"], "count": rec["count"],
            "min": round(min(rec["mins"]), 2) if rec["mins"] else None,
            "max": round(max(rec["maxs"]), 2) if rec["maxs"] else None,
            "avg": round(sum(rec["avgs"]) / len(rec["avgs"]), 2) if rec["avgs"] else None,
        })
    banks.sort(key=lambda x: (x["avg"] if x["avg"] is not None else 999.0, x["kor_co_nm"]))
    return {
        "ok": True,
        "source": FINLIFE_MORTGAGE_SOURCE,
        "source_note": "출처: 금융감독원 금융상품통합비교공시(금융상품한눈에) — 금융감독원 이용약관 제9조 제4항에 따라 출처를 표시합니다.",
        "as_of": as_of,
        "fetched_at": fetched_at,
        "count": summary["product_count"],
        "option_count": summary["option_count"],
        "summary": summary,
        "banks": banks,
        "products": products,
    }


def _finlife_mortgage_fetch(force=False):
    """금감원 주담대 금리 조회(6시간 캐시). 실패 시 직전 성공 캐시(stale)가 있으면 그것을 돌려준다."""
    now = time.time()
    cache = _FINLIFE_MORTGAGE_CACHE
    with _FINLIFE_MORTGAGE_LOCK:
        if not force and cache.get("data") and (now - float(cache.get("ts") or 0.0)) < FINLIFE_MORTGAGE_TTL_SEC:
            return cache["data"]
    key = (os.environ.get("FINLIFE_API_KEY") or "").strip()
    if not key:
        return {
            "ok": False, "reason": "no_key", "source": FINLIFE_MORTGAGE_SOURCE,
            "error": "금감원 주담대 금리 API 키(FINLIFE_API_KEY)가 서버에 설정되지 않아 불러오지 못했습니다.",
            "summary": None, "banks": [], "products": [], "count": 0,
        }
    base_all, opt_all, as_of, max_page = [], [], "", 1
    try:
        page = 1
        while page <= min(max_page, 5):
            r = requests.get(
                FINLIFE_MORTGAGE_URL,
                params={"auth": key, "topFinGrpNo": FINLIFE_MORTGAGE_TOPGROUP, "pageNo": page},
                timeout=12,
            )
            j = r.json() if r.status_code == 200 else {}
            res = (j.get("result") if isinstance(j, dict) else None) or {}
            err_cd = str(res.get("err_cd") or "")
            if err_cd and err_cd != "000":
                raise RuntimeError(f"금감원 API 오류({err_cd}): {str(res.get('err_msg') or '')[:80]}")
            base_all.extend(res.get("baseList") or [])
            opt_all.extend(res.get("optionList") or [])
            if not as_of:
                for b in (res.get("baseList") or []):
                    if isinstance(b, dict) and b.get("dcls_month"):
                        as_of = str(b.get("dcls_month"))
                        break
            try:
                max_page = int(res.get("max_page_no") or 1)
            except Exception:
                max_page = 1
            page += 1
        if not opt_all:
            raise RuntimeError("금감원 API 응답에 금리 옵션이 없습니다.")
    except Exception as e:
        stale = cache.get("data")
        with _FINLIFE_MORTGAGE_LOCK:
            cache["err_ts"] = now
            cache["err"] = str(e)[:160]
        if stale:
            out = dict(stale)
            out["stale"] = True
            out["stale_note"] = "금감원 API를 바로 부르지 못해 직전에 받아 둔 금리를 보여 드립니다."
            return out
        return {
            "ok": False, "reason": "upstream_error", "source": FINLIFE_MORTGAGE_SOURCE,
            "error": "금감원 주담대 금리를 불러오지 못했습니다: " + str(e)[:120],
            "summary": None, "banks": [], "products": [], "count": 0,
        }
    fetched_at = time.strftime("%Y-%m-%d %H:%M")
    data = _finlife_mortgage_build(base_all, opt_all, as_of, fetched_at)
    with _FINLIFE_MORTGAGE_LOCK:
        cache["ts"] = time.time()
        cache["data"] = data
        cache["err"] = ""
    return data


@app.get("/api/mortgage_rates")
def mortgage_rates():
    """[2026.12.27.12] 금감원 은행별 주택담보대출 공시 금리 — 사업성 분석 팝업 주담대 섹션이 쓴다."""
    force = str(request.args.get("refresh") or "").strip().lower() in ("1", "true", "yes", "on")
    out = _finlife_mortgage_fetch(force=force)
    resp = jsonify(out)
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
    fl = floors_for_pnu(pnu) if len(pnu) == 19 else []
    aug = augment_with_live_trades(
        ctx, pnu, lat, lng, land=None, umd=umd, hint_kind=hint_kind, danji_items=danji_items, building=building,
        floors=fl,
    )
    prop_kind = aug["prop_kind"]
    similar = aug["similar_trades"]
    similar_meta = aug["similar_meta"]
    shop_house = _shop_house_info(prop_kind, building, fl)
    valuation = compute_valuation(
        None, None, building, prop_kind, aug["exact_trades"], similar,
        cm_rows=aug.get("cm_rows"), target_pnu=pnu, floors=fl, shop_house=shop_house,
        val_excluded_cancelled=aug.get("ft_cancelled_count") or 0,
    )
    _partial_blocked = bool(aug.get("live_partial"))
    _partial_sources = list(aug.get("live_partial_sources") or [])
    if _partial_blocked:
        valuation = _partial_blocked_valuation(_partial_sources)
    elif isinstance(valuation, dict) and valuation.get("partial_blocked"):
        # [2026.12.31.18] .64 — 작업2 보류 가드(계산 도중 사실 자료 조회 실패)
        _partial_blocked = True
        _partial_sources = list(valuation.get("partial_sources") or []) or ["valuation"]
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
        prop_kind_basis=(aug.get("trades_meta") or {}).get("basis") or "",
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
        partial_blocked=bool(_partial_blocked),
        partial_sources=_partial_sources,
    )


# 직방 연동 헬퍼는 zigbang.py (2026.12.27.4 1단계 분리)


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


# [2026.12.27.8] ↻ 새로고침(refresh=1) — 요청 단위 contextvar(다른 동시 요청 영향 없음)
# [2026.12.31.18] .64 — refresh=1 의미를 둘로 나눈다:
#   · _FORCE_REFRESH : '최종 조회 결과' 캐시(SWR = _swr_get)만 건너뛰고 조회 파이프라인을 다시 계산한다.
#                      토지이음·핀테이트 건축물대장·공시지가·좌표·주변거래 버킷 같은 '사실 자료' 캐시는 그대로 재사용한다
#                      → 새로고침과 일반 조회의 추정시세가 같아지고 외부 호출이 크게 줄어 빠르다.
#   · _CACHE_BYPASS  : 사실 자료 캐시까지 모두 우회하는 진짜 강제 재조회(토지이용계획 상세·행위제한 탭 등).
_FORCE_REFRESH = contextvars.ContextVar("bibi_force_refresh", default=False)
_CACHE_BYPASS = contextvars.ContextVar("bibi_cache_bypass", default=False)


def _is_force_refresh() -> bool:
    try:
        return bool(_FORCE_REFRESH.get())
    except Exception:
        return False


def _is_cache_bypass() -> bool:
    try:
        return bool(_CACHE_BYPASS.get())
    except Exception:
        return False


def _cache_read(key: str, ttl: float):
    """live_cache(SQLite)에서 TTL 이내의 응답을 읽는다.

    [2026.12.31.18] .64 — 사실 자료 캐시는 _CACHE_BYPASS(진짜 강제 재조회)에서만 건너뛴다.
    refresh=1(↻)은 SWR 최종 결과만 다시 계산하고 이 캐시는 재사용한다.
    """
    if _is_cache_bypass():
        return None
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


# [2026.12.31.2] .48 — 병렬 스레드(비교사례 10개 동시 조회 등)가 같은 SQLite 캐시에 동시에 쓰다가
#   'database is locked' 로 조용히 실패해 캐시가 비고 같은 외부 호출을 다시 하던 문제 → 쓰기만 직렬화한다.
_CACHE_WRITE_LOCK = threading.Lock()


def _cache_write(key: str, payload):
    try:
        with _CACHE_WRITE_LOCK:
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


def _cm_fetch_similar(pnu: str, lat: float, lng: float, icon_type: str, distance: int = 500, limit: int = 50):
    """콘마켓 공개 API: 필지 반경 거래(실거래) 목록. distance_m=0 이 이 필지 자체 거래.

    API는 거리순으로 최대 50건(limit 상한 50, 100 이상은 400 오류)을 준다. 최신 거래까지 닿도록
    같은 반경에서 상한인 50건을 받고, 추정시세 계산에서 최신 거래부터 골라 쓴다.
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


def _fintate_parcel_bundle_ex(pnu: str):
    """19자리 PNU → (bundle, ok, source).
    bundle = {"rows": [해제 제외 실거래], "cancelled": [해제(취소) 거래]} (7일 캐시).
    [2026.12.29.5] 해제(취소) 거래를 버리지 않고 따로 모아 두어 추정시세 비교사례에서 실제로 제외된 건수를 센다.
    [2026.12.31.4] .50 — 실패(타임아웃·429·비정상 응답)와 정상 빈 응답을 구분하기 위해 ok/source 를 함께 돌려준다.
      source: "cache"(SQLite 캐시) · "http"(이번에 외부 응답 200) · "fail"(실패 — 캐시 금지)."""
    empty = {"rows": [], "cancelled": []}
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return empty, False, "fail"
    key = f"fintate_trades3:{pnu}"
    hit = _cache_read(key, FINTATE_TTL_SEC)
    if hit is not None:
        if isinstance(hit, dict):
            return {"rows": hit.get("rows") or [], "cancelled": hit.get("cancelled") or []}, True, "cache"
        # 이전 버전 캐시(리스트) 호환 — 해제 여부 없이 정상 거래만 저장돼 있음
        return {"rows": hit, "cancelled": []}, True, "cache"
    if _fintate_rate_limited():
        return empty, False, "fail"
    try:
        r = requests.get(
            "https://fintate.com/api/map/parcel-trades",
            params={"pnu": pnu, "size": 200, "page": 0},
            headers={"User-Agent": "BibiMapExplorer/1.0", "Accept": "application/json"},
            timeout=3.0,
        )
        if r.status_code == 429:
            _fintate_mark_rate_limited()
            return empty, False, "fail"
        if r.status_code != 200:
            return empty, False, "fail"
        data = r.json()
    except Exception:
        return empty, False, "fail"
    rows = data.get("rows") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return empty, False, "fail"
    slim = []
    cancelled = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        pt = row.get("propertyType") or ""
        conf = row.get("pnuConfidence")
        if pt == "LAND" and conf != "CONFIRMED":
            continue
        slim_row = {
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
            "buildYear": row.get("buildYear"),
        }
        if row.get("canceledAt"):
            slim_row["canceledAt"] = row.get("canceledAt")
            cancelled.append(slim_row)
            continue
        slim.append(slim_row)
    _cache_write(key, {"rows": slim, "cancelled": cancelled})
    return {"rows": slim, "cancelled": cancelled}, True, "http"


def _fintate_parcel_bundle(pnu: str):
    """19자리 PNU → {"rows": [해제 제외 실거래], "cancelled": [해제(취소) 거래]} (7일 캐시)."""
    return _fintate_parcel_bundle_ex(pnu)[0]


def _fintate_parcel_trades(pnu: str):
    """19자리 PNU → 필지 실거래 목록(핀테이트 공개 조회, 해제 거래 제외)."""
    return _fintate_parcel_bundle(pnu)["rows"]


def _fintate_parcel_cancelled(pnu: str):
    """19자리 PNU → 해제(취소) 거래 목록(추정시세 비교사례 제외 건수 집계용)."""
    return _fintate_parcel_bundle(pnu)["cancelled"]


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
# [2027.01.02.2] .89 2번 — 아파트 단지 인근 상가 참고 매물 반경(300m → 500m · 유사거래 아파트/상가와 통일)
APT_SHOP_LISTING_RADIUS_M = 500
FINTATE_NEARBY_TTL_SEC = FINTATE_TTL_SEC
FINTATE_NEARBY_TYPE = {
    "상업·업무": "COMMERCIAL",
    "토지": "LAND",
    "단독주택": "DETACHED_HOUSE",
    "공장·창고": "INDUSTRIAL",
    "연립·다세대": "ROW_HOUSE",
    "오피스텔": "OFFICETEL",
}

# ── [2026.12.31.4] .50 — 핀테이트 주변 실거래(반경 500m) 격자 버킷 캐시 + 주력 권역 사전 적재 ──────────
#   · 셀(0.0025°×0.0030°, 약 280m) 중심 반경 750m bbox 로 dots 를 받아 두고, 다거래 필지 확장(셀 중심 가까운 30곳)까지
#     버킷 하나에 담는다. 조회 지점은 버킷 dots 중 정확히 반경 500m 이내만 다시 걸러 쓰므로 조회 결과는 지점 기준 그대로다.
#   · 저장: Supabase nearby_trades_cache(있으면) → app_settings 폴백 → Supabase 없으면 로컬 SQLite(live_cache). 값은 gzip+base64.
#   · TTL 7일 · 최대 150버킷 · 핵심 권역(is_core) 30버킷 보호 · 총 저장 용량 8MB 상한(LRU 자동 삭제).
#   · 실패(타임아웃·429·비정상 응답)는 버킷에 저장하지 않는다.
NEARBY_CACHE_TTL_SEC = 7 * 86400
NEARBY_CACHE_MAX_BUCKETS = 150
NEARBY_CACHE_CORE_MAX = 30
NEARBY_CACHE_MAX_BYTES = 8 * 1024 * 1024
NEARBY_CACHE_MAX_BUCKET_BYTES = 400 * 1024
NEARBY_CACHE_L1_MAX = 32
NEARBY_CACHE_CELL_LAT = 0.0025
NEARBY_CACHE_CELL_LNG = 0.0030
NEARBY_CACHE_FETCH_RADIUS_M = 750   # 반경 500m + 셀 반대각선(약 194m) + 여유
NEARBY_CACHE_BUNDLE_PICK = 30
NEARBY_CACHE_BUNDLE_WORKERS = 10
NEARBY_CACHE_REC_V = 1

_NB_REC_LOCK = threading.RLock()
_NB_L1 = collections.OrderedDict()   # key -> {"rec", "ts", "atime"}
_NB_REG = None                       # key -> {"ts","atime","rb","sb","core","rg"}
_NB_REG_TS = 0.0
_NB_REG_TTL = 300.0


def _nb_cell_key(pt, lat, lng):
    """좌표 → (버킷 키, 셀 중심 lat, lng). 키는 ASCII 만 쓴다(예: ROW_HOUSE_14080_43021)."""
    latf = float(lat); lngf = float(lng)
    i = int(math.floor(latf / NEARBY_CACHE_CELL_LAT))
    j = int(math.floor(lngf / NEARBY_CACHE_CELL_LNG))
    clat = round((i + 0.5) * NEARBY_CACHE_CELL_LAT, 7)
    clng = round((j + 0.5) * NEARBY_CACHE_CELL_LNG, 7)
    return f"{pt}_{i}_{j}", clat, clng


def _nb_mode():
    try:
        return "supabase" if supabase_store.is_enabled() else "local"
    except Exception:
        return "local"


def _nb_local_index_read():
    try:
        conn = get_db()
        try:
            row = conn.execute("SELECT payload FROM live_cache WHERE key = ?", ("nbkt___index",)).fetchone()
        finally:
            conn.close()
        if row:
            idx = json.loads(row[0] or "{}")
            if isinstance(idx, dict):
                return idx
    except Exception:
        pass
    return {}


def _nb_local_index_write(idx):
    try:
        with _CACHE_WRITE_LOCK:
            conn = get_db()
            try:
                conn.execute(
                    "INSERT OR REPLACE INTO live_cache (key, payload, ts) VALUES (?, ?, ?)",
                    ("nbkt___index", json.dumps(idx, ensure_ascii=False), time.time()),
                )
                conn.commit()
            finally:
                conn.close()
        return True
    except Exception:
        return False


def _nb_store_get(key):
    if _nb_mode() == "supabase":
        try:
            return supabase_store.nearby_cache_get(key)
        except Exception:
            return None
    try:
        conn = get_db()
        try:
            row = conn.execute("SELECT payload FROM live_cache WHERE key = ?", (f"nbkt-{key}",)).fetchone()
        finally:
            conn.close()
        if not row:
            return None
        env = json.loads(row[0] or "{}")
        if not isinstance(env, dict):
            return None
        return {"payload": env.get("p") or "", "ts": float(env.get("ts") or 0), "atime": float(env.get("atime") or 0),
                "raw_bytes": int(env.get("rb") or 0), "stored_bytes": int(env.get("sb") or 0),
                "is_core": bool(env.get("core")), "region": str(env.get("rg") or "")}
    except Exception:
        return None


def _nb_store_put(key, b64, meta):
    if _nb_mode() == "supabase":
        try:
            return bool(supabase_store.nearby_cache_put(
                key, b64, meta["ts"], meta["atime"], meta["rb"], meta["sb"], meta["core"], meta["rg"]))
        except Exception:
            return False
    env = {"p": b64, "ts": meta["ts"], "atime": meta["atime"], "rb": meta["rb"], "sb": meta["sb"],
           "core": 1 if meta["core"] else 0, "rg": meta["rg"]}
    try:
        with _CACHE_WRITE_LOCK:
            conn = get_db()
            try:
                conn.execute(
                    "INSERT OR REPLACE INTO live_cache (key, payload, ts) VALUES (?, ?, ?)",
                    (f"nbkt-{key}", json.dumps(env, ensure_ascii=False), meta["ts"]),
                )
                conn.commit()
            finally:
                conn.close()
    except Exception:
        return False
    idx = _nb_local_index_read()
    idx[key] = {"ts": meta["ts"], "atime": meta["atime"], "rb": meta["rb"], "sb": meta["sb"],
                "core": bool(meta["core"]), "rg": meta["rg"]}
    _nb_local_index_write(idx)
    return True


def _nb_store_delete_many(keys):
    ks = [str(x) for x in (keys or []) if x]
    if not ks:
        return 0
    if _nb_mode() == "supabase":
        try:
            return int(supabase_store.nearby_cache_delete_many(ks) or 0)
        except Exception:
            return 0
    try:
        with _CACHE_WRITE_LOCK:
            conn = get_db()
            try:
                for k in ks:
                    conn.execute("DELETE FROM live_cache WHERE key = ?", (f"nbkt-{k}",))
                conn.commit()
            finally:
                conn.close()
    except Exception:
        pass
    idx = _nb_local_index_read()
    for k in ks:
        idx.pop(k, None)
    _nb_local_index_write(idx)
    return len(ks)


def _nb_list_meta():
    if _nb_mode() == "supabase":
        try:
            return supabase_store.nearby_cache_list_meta() or []
        except Exception:
            return []
    idx = _nb_local_index_read()
    out = []
    for k, m in idx.items():
        if isinstance(m, dict):
            out.append({"k": str(k), "ts": float(m.get("ts") or 0), "atime": float(m.get("atime") or 0),
                        "rb": int(m.get("rb") or 0), "sb": int(m.get("sb") or 0),
                        "core": bool(m.get("core")), "rg": str(m.get("rg") or "")})
    return out


def _nb_registry(force=False):
    """전체 버킷 메타 레지스트리(메모리 캐시 300초). 저장소가 비어 있으면 {}."""
    global _NB_REG, _NB_REG_TS
    with _NB_REC_LOCK:
        now = time.time()
        if _NB_REG is None or force or (now - _NB_REG_TS) > _NB_REG_TTL:
            reg = {}
            try:
                for row in _nb_list_meta():
                    k = str(row.get("k") or row.get("key") or "")
                    if not k:
                        continue
                    reg[k] = {"ts": float(row.get("ts") or 0), "atime": float(row.get("atime") or 0),
                              "rb": int(row.get("rb") if row.get("rb") is not None else (row.get("raw_bytes") or 0)),
                              "sb": int(row.get("sb") if row.get("sb") is not None else (row.get("stored_bytes") or 0)),
                              "core": bool(row.get("core") if row.get("core") is not None else row.get("is_core")),
                              "rg": str(row.get("rg") or row.get("region") or "")}
            except Exception:
                reg = _NB_REG or {}
            _NB_REG = reg
            _NB_REG_TS = now
        return _NB_REG


def _nb_reg_reset():
    """테스트·진단용 — 메모리 레지스트리/ L1 비우기."""
    global _NB_REG, _NB_REG_TS
    with _NB_REC_LOCK:
        _NB_L1.clear()
        _NB_REG = None
        _NB_REG_TS = 0.0


def _nb_enforce_caps(keep=None):
    """만료·core 상한(30)·전체 150버킷·총 저장 8MB 상한을 강제한다. 축출된 키 목록을 돌려준다."""
    reg = _nb_registry()
    now = time.time()
    evicted = []

    def _drop(k):
        reg.pop(k, None)
        _NB_L1.pop(k, None)
        evicted.append(k)

    for k in [k for k, m in list(reg.items()) if (now - float(m.get("ts") or 0)) > NEARBY_CACHE_TTL_SEC]:
        _drop(k)
    core_keys = [k for k, m in reg.items() if m.get("core")]
    while len(core_keys) > NEARBY_CACHE_CORE_MAX:
        pool = [k for k in core_keys if k != keep]
        if not pool:
            break
        victim = min(pool, key=lambda x: (float(reg[x].get("atime") or 0), float(reg[x].get("ts") or 0)))
        core_keys.remove(victim)
        _drop(victim)

    def _over():
        total_b = sum(int(m.get("sb") or 0) for m in reg.values())
        return len(reg) > NEARBY_CACHE_MAX_BUCKETS or total_b > NEARBY_CACHE_MAX_BYTES

    while _over():
        noncore = [k for k in reg if not reg[k].get("core") and k != keep]
        pool = noncore if noncore else [k for k in reg if k != keep]
        if not pool:
            break
        victim = min(pool, key=lambda x: (float(reg[x].get("atime") or 0), float(reg[x].get("ts") or 0)))
        _drop(victim)
    if evicted:
        _nb_store_delete_many(evicted)
    return evicted


def _nb_global_stats():
    try:
        reg = _nb_registry()
        sb = sum(int(m.get("sb") or 0) for m in reg.values())
        rb = sum(int(m.get("rb") or 0) for m in reg.values())
        return {"count": len(reg), "core_count": sum(1 for m in reg.values() if m.get("core")),
                "stored_bytes": sb, "raw_bytes": rb, "size_kb": round(sb / 1024.0, 1), "raw_kb": round(rb / 1024.0, 1)}
    except Exception:
        return {"count": 0, "core_count": 0, "stored_bytes": 0, "raw_bytes": 0, "size_kb": 0.0, "raw_kb": 0.0}


def _nb_bucket_get(key):
    """버킷 하나 읽기 → (rec 또는 None, layer: memory|storage|miss). 7일 지난 버킷은 자동 삭제·무시."""
    now = time.time()
    with _NB_REC_LOCK:
        hit = _NB_L1.get(key)
        if hit:
            if now - float(hit.get("ts") or 0) <= NEARBY_CACHE_TTL_SEC:
                _NB_L1.move_to_end(key)
                hit["atime"] = now
                reg = _nb_registry()
                m = reg.get(key)
                if m:
                    m["atime"] = now
                return hit["rec"], "memory"
            _NB_L1.pop(key, None)
    env = _nb_store_get(key)
    if not env:
        reg = _nb_registry()
        if key in reg:
            reg.pop(key, None)
        return None, "miss"
    ts = float(env.get("ts") or 0)
    if now - ts > NEARBY_CACHE_TTL_SEC or not env.get("payload"):
        try:
            _nb_store_delete_many([key])
            _nb_registry().pop(key, None)
        except Exception:
            pass
        return None, "miss"
    try:
        raw = gzip.decompress(base64.b64decode(str(env["payload"]).encode("ascii")))
        rec = json.loads(raw.decode("utf-8"))
    except Exception:
        return None, "miss"
    if not isinstance(rec, dict):
        return None, "miss"
    with _NB_REC_LOCK:
        _NB_L1[key] = {"rec": rec, "ts": ts, "atime": now}
        while len(_NB_L1) > NEARBY_CACHE_L1_MAX:
            _NB_L1.popitem(last=False)
        reg = _nb_registry()
        reg[key] = {"ts": ts, "atime": now, "rb": int(env.get("raw_bytes") or 0),
                    "sb": int(env.get("stored_bytes") or 0), "core": bool(env.get("is_core")),
                    "rg": str(env.get("region") or "")}
    return rec, "storage"


def _nb_bucket_save(rec, is_core=None, region=None):
    """버킷 저장 — gzip+base64, 상한(150버킷/8MB/core 30) 강제. 실패해도 예외 없이 결과 dict."""
    try:
        key = str((rec or {}).get("key") or "")
        if not key:
            return {"saved": False, "reason": "nokey"}
        reg = _nb_registry()
        prev = reg.get(key) or {}
        if is_core is None:
            is_core = bool(prev.get("core"))
        if region is None:
            region = str(prev.get("rg") or "")
        rec = dict(rec)
        rec["is_core"] = bool(is_core)
        rec["region"] = str(region or "")
        rec["atime"] = time.time()
        raw = json.dumps(rec, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz = gzip.compress(raw, 6)
        b64 = base64.b64encode(gz).decode("ascii")
        rb = len(raw); sb = len(b64)
        if sb > NEARBY_CACHE_MAX_BUCKET_BYTES:
            return {"saved": False, "reason": "too_big", "stored_bytes": sb, "raw_bytes": rb}
        meta = {"ts": float(rec.get("ts") or time.time()), "atime": rec["atime"], "rb": rb, "sb": sb,
                "core": bool(is_core), "rg": str(region or "")}
        # 저장·축출은 직렬화(폴백 인덱스 read-modify-write 경합 방지) — RLock 이라 안에서 registry 접근 가능
        with _NB_REC_LOCK:
            ok = _nb_store_put(key, b64, meta)
            if not ok:
                return {"saved": False, "reason": "store_failed", "stored_bytes": sb, "raw_bytes": rb}
            reg[key] = meta
            _NB_L1[key] = {"rec": rec, "ts": meta["ts"], "atime": meta["atime"]}
            _NB_L1.move_to_end(key)
            while len(_NB_L1) > NEARBY_CACHE_L1_MAX:
                _NB_L1.popitem(last=False)
            evicted = _nb_enforce_caps(keep=key)
        return {"saved": True, "stored_bytes": sb, "raw_bytes": rb, "evicted": evicted, "stats": _nb_global_stats()}
    except Exception as e:  # noqa: BLE001
        return {"saved": False, "reason": "error:" + type(e).__name__}


def _nb_prune_bundle(bundle, prop_kind):
    """버킷에 담을 묶음 거래 정리 — 이 유형·최근 7년 행만, 사용하는 필드만 남긴다(용량 최소화)."""
    fields = ("propertyType", "dealDate", "dealAmount", "dealArea", "exclusiveArea", "totalArea", "platArea",
              "ledgerSiteArea", "ledgerFloorArea", "floorNo", "houseType", "buildingUse", "complexName", "canceledAt")
    min_ymd = f"{time.localtime().tm_year - 7:04d}-01-01"

    def _row(r):
        if not isinstance(r, dict):
            return None
        if FINTATE_KIND_BY_TYPE.get(r.get("propertyType") or "") != prop_kind:
            return None
        dd = str(r.get("dealDate") or "")[:10]
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", dd) or dd < min_ymd:
            return None
        return {k: r.get(k) for k in fields if k in r}

    rows = [x for x in (_row(r) for r in (bundle or {}).get("rows") or []) if x]
    canc = [x for x in (_row(r) for r in (bundle or {}).get("cancelled") or []) if x]
    return {"rows": rows, "cancelled": canc}


# ── [2026.12.31.5] .51 — 11번: 토지이음(eum) · 개별공시지가(price) · 좌표·필지경계(pnu) 30일 장기 캐시 ──
#   · .50 주변 실거래 버킷 캐시와 같은 인프라(gzip+base64 · Supabase 전용 테이블 → app_settings 폴백 → 로컬 SQLite).
#   · TTL 30일 · 총 500항목 · 총 저장 용량 12MB 상한(LRU 자동 삭제, 세 종류 합산 관리) · 실패·부분 응답은 저장하지 않는다.
LONG_CACHE_TTL_SEC = 30 * 86400
LONG_CACHE_MAX_ITEMS = 500
LONG_CACHE_MAX_BYTES = 12 * 1024 * 1024
LONG_CACHE_MAX_ITEM_BYTES = 300 * 1024
LONG_CACHE_L1_MAX = 128

_LC_REC_LOCK = threading.RLock()
_LC_L1 = collections.OrderedDict()
_LC_REG = None
_LC_REG_TS = 0.0
_LC_REG_TTL = 300.0
_LC_HIT_COUNTER = {"pnu": 0, "eum": 0, "price": 0, "act": 0, "ledger": 0}
_LC_HIT_LOCK = threading.Lock()

# [2026.12.31.18] .64 — 조회 결과 캐시(SWR)를 장기 캐시(parcel_long_cache)에 kind="swr" 로 영구 저장한다.
#   · 재배포·재기동으로 로컬 SQLite(lookup_swr.sqlite3)·메모리가 비어도 12시간 신선 캐시가 살아 있게 한다.
#   · 키는 "swr:<sha1>" — 주소 문자열의 한글·공백·특수문자·길이를 저장소 키로 쓰지 않는다.
#   · 사실 자료 캐시(pnu·eum·price·act)의 500항목/12MB 상한과 서로 밀어내지 않도록 swr 은 자체 상한으로 따로 관리한다.
_LC_SWR_PREFIX = "swr:"
_SWR_LC_MAX_ITEMS = 60
_SWR_LC_MAX_BYTES = 4 * 1024 * 1024


def _lc_is_swr_key(k):
    return str(k or "").startswith(_LC_SWR_PREFIX)


def _lc_swr_key(key):
    return hashlib.sha1(str(key or "").encode("utf-8")).hexdigest()


def _lc_key(kind, key):
    return f"{str(kind or '').strip()}:{str(key or '').strip()}"


def _lc_count_hit(kind):
    try:
        with _LC_HIT_LOCK:
            if kind in _LC_HIT_COUNTER:
                _LC_HIT_COUNTER[kind] += 1
    except Exception:
        pass


def _lc_hits_snapshot():
    try:
        with _LC_HIT_LOCK:
            return dict(_LC_HIT_COUNTER)
    except Exception:
        return {}


def _lc_mode():
    try:
        return "supabase" if supabase_store.is_enabled() else "local"
    except Exception:
        return "local"


def _lc_local_index_read():
    try:
        conn = get_db()
        try:
            row = conn.execute("SELECT payload FROM live_cache WHERE key = ?", ("plc___index",)).fetchone()
        finally:
            conn.close()
        if row:
            idx = json.loads(row[0] or "{}")
            if isinstance(idx, dict):
                return idx
    except Exception:
        pass
    return {}


def _lc_local_index_write(idx):
    try:
        with _CACHE_WRITE_LOCK:
            conn = get_db()
            try:
                conn.execute(
                    "INSERT OR REPLACE INTO live_cache (key, payload, ts) VALUES (?, ?, ?)",
                    ("plc___index", json.dumps(idx, ensure_ascii=False), time.time()),
                )
                conn.commit()
            finally:
                conn.close()
        return True
    except Exception:
        return False


def _lc_store_get(k):
    if _lc_mode() == "supabase":
        try:
            return supabase_store.long_cache_get(k)
        except Exception:
            return None
    try:
        conn = get_db()
        try:
            row = conn.execute("SELECT payload FROM live_cache WHERE key = ?", (f"plc-{k}",)).fetchone()
        finally:
            conn.close()
        if not row:
            return None
        env = json.loads(row[0] or "{}")
        if not isinstance(env, dict):
            return None
        return {"payload": env.get("p") or "", "ts": float(env.get("ts") or 0), "atime": float(env.get("atime") or 0),
                "raw_bytes": int(env.get("rb") or 0), "stored_bytes": int(env.get("sb") or 0), "region": str(env.get("rg") or "")}
    except Exception:
        return None


def _lc_store_put(k, b64, meta):
    if _lc_mode() == "supabase":
        try:
            return bool(supabase_store.long_cache_put(k, b64, meta["ts"], meta["atime"], meta["rb"], meta["sb"], meta["rg"]))
        except Exception:
            return False
    env = {"p": b64, "ts": meta["ts"], "atime": meta["atime"], "rb": meta["rb"], "sb": meta["sb"], "rg": meta["rg"]}
    try:
        with _CACHE_WRITE_LOCK:
            conn = get_db()
            try:
                conn.execute(
                    "INSERT OR REPLACE INTO live_cache (key, payload, ts) VALUES (?, ?, ?)",
                    (f"plc-{k}", json.dumps(env, ensure_ascii=False), meta["ts"]),
                )
                conn.commit()
            finally:
                conn.close()
    except Exception:
        return False
    idx = _lc_local_index_read()
    idx[k] = {"ts": meta["ts"], "atime": meta["atime"], "rb": meta["rb"], "sb": meta["sb"], "rg": meta["rg"]}
    _lc_local_index_write(idx)
    return True


def _lc_store_delete_many(keys):
    ks = [str(x) for x in (keys or []) if x]
    if not ks:
        return 0
    if _lc_mode() == "supabase":
        try:
            return int(supabase_store.long_cache_delete_many(ks) or 0)
        except Exception:
            return 0
    try:
        with _CACHE_WRITE_LOCK:
            conn = get_db()
            try:
                for k in ks:
                    conn.execute("DELETE FROM live_cache WHERE key = ?", (f"plc-{k}",))
                conn.commit()
            finally:
                conn.close()
    except Exception:
        pass
    idx = _lc_local_index_read()
    for k in ks:
        idx.pop(k, None)
    _lc_local_index_write(idx)
    return len(ks)


def _lc_list_meta():
    if _lc_mode() == "supabase":
        try:
            return supabase_store.long_cache_list_meta() or []
        except Exception:
            return []
    idx = _lc_local_index_read()
    out = []
    for k, m in idx.items():
        if isinstance(m, dict):
            out.append({"k": str(k), "ts": float(m.get("ts") or 0), "atime": float(m.get("atime") or 0),
                        "rb": int(m.get("rb") or 0), "sb": int(m.get("sb") or 0), "rg": str(m.get("rg") or "")})
    return out


def _lc_registry(force=False):
    global _LC_REG, _LC_REG_TS
    with _LC_REC_LOCK:
        now = time.time()
        if _LC_REG is None or force or (now - _LC_REG_TS) > _LC_REG_TTL:
            reg = {}
            try:
                for row in _lc_list_meta():
                    k = str(row.get("k") or row.get("key") or "")
                    if not k:
                        continue
                    reg[k] = {"ts": float(row.get("ts") or 0), "atime": float(row.get("atime") or 0),
                              "rb": int(row.get("rb") if row.get("rb") is not None else (row.get("raw_bytes") or 0)),
                              "sb": int(row.get("sb") if row.get("sb") is not None else (row.get("stored_bytes") or 0)),
                              "rg": str(row.get("rg") or row.get("region") or "")}
            except Exception:
                reg = _LC_REG or {}
            _LC_REG = reg
            _LC_REG_TS = now
        return _LC_REG


def _lc_reset():
    """테스트·진단용 — 장기 캐시 메모리(L1·레지스트리·적중 카운터) 비우기."""
    global _LC_REG, _LC_REG_TS
    with _LC_REC_LOCK:
        _LC_L1.clear()
        _LC_REG = None
        _LC_REG_TS = 0.0
    with _LC_HIT_LOCK:
        for _k in list(_LC_HIT_COUNTER.keys()):
            _LC_HIT_COUNTER[_k] = 0


def _lc_enforce_caps(keep=None):
    """장기 캐시 상한 강제 — 사실 자료 캐시(pnu·eum·price·act)와 SWR 영구 캐시(swr:)는 상한을 따로 센다.
    [2026.12.31.18] .64 — swr 항목이 500항목/12MB 사실 자료 캐시를 밀어내지 않게 분리하고,
    swr 자체는 _SWR_LC_MAX_ITEMS·_SWR_LC_MAX_BYTES 로 LRU 정리한다."""
    reg = _lc_registry()
    now = time.time()
    evicted = []

    def _drop(k):
        reg.pop(k, None)
        _LC_L1.pop(k, None)
        evicted.append(k)

    for k in [k for k, m in list(reg.items()) if (now - float(m.get("ts") or 0)) > LONG_CACHE_TTL_SEC]:
        _drop(k)

    def _over():
        fact = [m for k, m in reg.items() if not _lc_is_swr_key(k)]
        total_b = sum(int(m.get("sb") or 0) for m in fact)
        return len(fact) > LONG_CACHE_MAX_ITEMS or total_b > LONG_CACHE_MAX_BYTES

    while _over():
        pool = [k for k in reg if k != keep and not _lc_is_swr_key(k)]
        if not pool:
            break
        victim = min(pool, key=lambda x: (float(reg[x].get("atime") or 0), float(reg[x].get("ts") or 0)))
        _drop(victim)

    def _swr_over():
        swr = [m for k, m in reg.items() if _lc_is_swr_key(k)]
        return len(swr) > _SWR_LC_MAX_ITEMS or sum(int(m.get("sb") or 0) for m in swr) > _SWR_LC_MAX_BYTES

    while _swr_over():
        pool = [k for k in reg if k != keep and _lc_is_swr_key(k)]
        if not pool:
            break
        victim = min(pool, key=lambda x: (float(reg[x].get("atime") or 0), float(reg[x].get("ts") or 0)))
        _drop(victim)

    if evicted:
        _lc_store_delete_many(evicted)
    return evicted


def _lc_global_stats():
    try:
        reg = _lc_registry()
        by_kind = {}
        for k, m in reg.items():
            kd = str(k).split(":", 1)[0]
            b = by_kind.setdefault(kd, {"count": 0, "stored_bytes": 0})
            b["count"] += 1
            b["stored_bytes"] += int(m.get("sb") or 0)
        # [2026.12.31.18] .64 — count/stored_bytes 는 사실 자료 캐시 상한 대상만 센다(swr 은 별도 필드).
        fact = [m for k, m in reg.items() if not _lc_is_swr_key(k)]
        swr = [m for k, m in reg.items() if _lc_is_swr_key(k)]
        sb = sum(int(m.get("sb") or 0) for m in fact)
        rb = sum(int(m.get("rb") or 0) for m in fact)
        swr_sb = sum(int(m.get("sb") or 0) for m in swr)
        swr_rb = sum(int(m.get("rb") or 0) for m in swr)
        return {"count": len(fact), "stored_bytes": sb, "raw_bytes": rb,
                "size_kb": round(sb / 1024.0, 1), "raw_kb": round(rb / 1024.0, 1), "by_kind": by_kind,
                "swr": {"count": len(swr), "stored_bytes": swr_sb, "raw_bytes": swr_rb,
                        "size_kb": round(swr_sb / 1024.0, 1), "max_items": _SWR_LC_MAX_ITEMS, "max_bytes": _SWR_LC_MAX_BYTES},
                "max_items": LONG_CACHE_MAX_ITEMS, "max_bytes": LONG_CACHE_MAX_BYTES, "ttl_sec": LONG_CACHE_TTL_SEC}
    except Exception:
        return {"count": 0, "stored_bytes": 0, "raw_bytes": 0, "size_kb": 0.0, "raw_kb": 0.0, "by_kind": {},
                "swr": {"count": 0, "stored_bytes": 0, "raw_bytes": 0, "size_kb": 0.0,
                        "max_items": _SWR_LC_MAX_ITEMS, "max_bytes": _SWR_LC_MAX_BYTES},
                "max_items": LONG_CACHE_MAX_ITEMS, "max_bytes": LONG_CACHE_MAX_BYTES, "ttl_sec": LONG_CACHE_TTL_SEC}


def _lc_get(kind, key, count_hit=True, _depth=0):
    """장기 캐시 읽기 — TTL 30일 이내 레코드의 payload(dict) 사본을 돌려준다. 없으면 None.
    [2026.12.31.18] .64 — refresh=1(↻)은 SWR 최종 결과만 다시 계산하고 이 30일 사실 자료 캐시는 재사용한다.
    _CACHE_BYPASS(진짜 강제 재조회)에서만 건너뛴다."""
    if _is_cache_bypass():
        return None
    k = _lc_key(kind, key)
    if k.endswith(":"):
        return None
    now = time.time()
    with _LC_REC_LOCK:
        hit = _LC_L1.get(k)
        if hit:
            if now - float(hit.get("ts") or 0) <= LONG_CACHE_TTL_SEC:
                _LC_L1.move_to_end(k)
                hit["atime"] = now
                m = _lc_registry().get(k)
                if m:
                    m["atime"] = now
                if count_hit:
                    _lc_count_hit(kind)
                try:
                    return json.loads(json.dumps(hit.get("payload"), ensure_ascii=False))
                except Exception:
                    return None
            _LC_L1.pop(k, None)
    env = _lc_store_get(k)
    if not env:
        reg = _lc_registry()
        if k in reg:
            reg.pop(k, None)
        return None
    ts = float(env.get("ts") or 0)
    if now - ts > LONG_CACHE_TTL_SEC or not env.get("payload"):
        try:
            _lc_store_delete_many([k])
            _lc_registry().pop(k, None)
            if _depth < 2:
                return _lc_get(kind, key, count_hit=count_hit, _depth=_depth + 1)
        except Exception:
            pass
        return None
    try:
        raw = gzip.decompress(base64.b64decode(str(env["payload"]).encode("ascii")))
        rec = json.loads(raw.decode("utf-8"))
    except Exception:
        return None
    payload = rec.get("payload") if isinstance(rec, dict) else rec
    if not isinstance(payload, dict):
        return None
    with _LC_REC_LOCK:
        _LC_L1[k] = {"payload": payload, "ts": ts, "atime": now}
        while len(_LC_L1) > LONG_CACHE_L1_MAX:
            _LC_L1.popitem(last=False)
        reg = _lc_registry()
        reg[k] = {"ts": ts, "atime": now, "rb": int(env.get("raw_bytes") or 0),
                  "sb": int(env.get("stored_bytes") or 0), "rg": str(env.get("region") or "")}
    if count_hit:
        _lc_count_hit(kind)
    try:
        return json.loads(json.dumps(payload, ensure_ascii=False))
    except Exception:
        return None


def _lc_put(kind, key, payload):
    """장기 캐시 저장 — gzip+base64, 총 500항목·12MB 상한 강제. 실패해도 예외 없이 결과 dict."""
    try:
        k = _lc_key(kind, key)
        if k.endswith(":") or not isinstance(payload, dict):
            return {"saved": False, "reason": "invalid"}
        now = time.time()
        rec = {"k": k, "kind": str(kind), "ts": now, "payload": payload}
        raw = json.dumps(rec, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz = gzip.compress(raw, 6)
        b64 = base64.b64encode(gz).decode("ascii")
        rb = len(raw); sb = len(b64)
        if sb > LONG_CACHE_MAX_ITEM_BYTES:
            return {"saved": False, "reason": "too_big", "stored_bytes": sb, "raw_bytes": rb}
        meta = {"ts": now, "atime": now, "rb": rb, "sb": sb, "rg": str(kind)}
        with _LC_REC_LOCK:
            ok = _lc_store_put(k, b64, meta)
            if not ok:
                return {"saved": False, "reason": "store_failed", "stored_bytes": sb, "raw_bytes": rb}
            reg = _lc_registry()
            reg[k] = meta
            _LC_L1[k] = {"payload": payload, "ts": now, "atime": now}
            _LC_L1.move_to_end(k)
            while len(_LC_L1) > LONG_CACHE_L1_MAX:
                _LC_L1.popitem(last=False)
            evicted = _lc_enforce_caps(keep=k)
        return {"saved": True, "stored_bytes": sb, "raw_bytes": rb, "evicted": evicted, "stats": _lc_global_stats()}
    except Exception as e:  # noqa: BLE001
        return {"saved": False, "reason": "error:" + type(e).__name__}


def _fintate_bbox_dots(pt, lat, lng, radius):
    """핀테이트 dots 를 지정 반경 bbox 로 직접 받아 요약 목록으로 → (slim, ok, http_ms).
    실패(429·비정상 응답·타임아웃)는 ok=False — 버킷에 저장하지 않는다."""
    if _fintate_rate_limited():
        return [], False, 0
    try:
        lat = float(lat); lng = float(lng)
    except Exception:
        return [], False, 0
    if not (-90 < lat < 90 and -180 < lng < 180):
        return [], False, 0
    dlat = radius / 111320.0
    dlng = radius / (111320.0 * max(0.2, math.cos(math.radians(lat))))
    t0 = time.time()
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
        if r.status_code == 429:
            _fintate_mark_rate_limited()
            return [], False, 0
        if r.status_code != 200:
            return [], False, 0
        data = r.json()
    except Exception:
        return [], False, 0
    ms = int(round((time.time() - t0) * 1000))
    dots = data.get("dots") if isinstance(data, dict) else None
    if not isinstance(dots, list):
        return [], False, 0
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
            amt = float(x.get("dealAmount") or 0)
            if amt <= 0:
                continue
        except Exception:
            continue
        slim.append({
            "pnu": pnu, "lat": x.get("lat"), "lon": x.get("lon"),
            "structureType": x.get("structureType") or "",
            "dealDate": d[:10], "dealAmount": amt,
            "area": float(x.get("area") or 0), "landArea": float(x.get("landArea") or 0),
            "dealCount": x.get("dealCount"),
        })
    return slim, True, ms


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
    if _fintate_rate_limited():
        return []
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
        if r.status_code == 429:
            _fintate_mark_rate_limited()
            return []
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
            # [2027.01.02.1] .88 1번 — 유사거래 카드 배지 삭제(출처 안내에만 쓰는 ref_source)
            "ref_source": f"참고 · 인근 {rk}",
            "ref_kind": rk,
        }
        if dt == "전세" and area > 0 and dep_man > 0:
            item["unit_man_py"] = int(round(dep_man / (area / PY_SQM)))
        out2.append(item)
    out2.sort(key=lambda t: (str(t.get("deal_ymd") or ""), -float(t.get("dist_m") or 0)), reverse=True)
    return out2[:limit]


def _ratio_market_from_candidates(cands, sale_est, target_area):
    """후보 단지들의 전세가율 중앙값 × 대상 매매 추정시세 → 적정 전세·월세."""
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
        인근 유사 단지의 (전세 평당가 ÷ 매매 평당가) 중앙값 × 대상 매매 추정시세.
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
        # Tier 2 — 인근 유사 단지의 전세가율(전세 평당가 ÷ 매매 평당가) 중앙값 × 대상 매매 추정시세.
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
                "전세가율 방식으로 계산한 참고 시세입니다. " + ratio_basis + "를 대상 매매 추정시세에 적용했습니다. "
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

def _fintate_industrial_purps_verdict(pnu):
    """[2027.01.01.18] .84 1번 — 공장·창고 주변 실거래 필지의 건축물대장 주용도 교차 검증(단일 헬퍼).
    핀테이트 INDUSTRIAL dots 에는 근린생활시설·상업·업무 같은 다른 용도 필지가 섞여 내려온다
    (예: 경기 평택시 합정동 866-2 — 대지 405.7㎡·24.5억이지만 대장 주용도는 제1종근린생활시설).
    · 반환: "yes" = 공장·창고(공장·창고 어느 한 동이라도 해당) · "no" = 공장·창고가 아님 · "unknown" = 대장으로 확인 불가
    · 대장 상세는 _fintate_parcel_detail 7일 캐시를 그대로 쓴다(추가 호출 최소).
    """
    if not (isinstance(pnu, str) and re.fullmatch(r"\d{19}", pnu or "")):
        return "unknown"
    try:
        det = _fintate_parcel_detail(pnu)
    except Exception:
        det = None
    if det is None:
        return "unknown"
    blds = [b for b in (det.get("buildings") or []) if isinstance(b, dict)]
    if not blds:
        return "unknown"
    any_cls = False
    any_ind = False
    for b in blds:
        k = classify_main_purps(b.get("mainUse") or "")
        if not k and b.get("useEtc"):
            k = classify_main_purps(b.get("useEtc") or "")
        if k:
            any_cls = True
            if k == "공장·창고":
                any_ind = True
    if any_ind:
        return "yes"
    if any_cls:
        return "no"
    return "unknown"


def _fintate_radius_dots(pt, lat, lng, radius):
    """반경 bbox 핀테이트 dots(7일 캐시) → (slim, ok).
    [2027.01.01.20] .86 1번 — 공장·창고 비교사례 반경 확장(1km·2km) 전용. 500m 버킷 캐시와 섞지 않는다."""
    try:
        latf = float(lat); lngf = float(lng)
    except Exception:
        return [], False
    if not (-90 < latf < 90 and -180 < lngf < 180):
        return [], False
    key = f"fintate_rad_dots:{pt}:{round(latf, 5)}:{round(lngf, 5)}:{int(radius)}"
    hit = _cache_read(key, FINTATE_NEARBY_TTL_SEC)
    if hit is not None:
        return (hit if isinstance(hit, list) else []), True
    slim, ok, _ms = _fintate_bbox_dots(pt, latf, lngf, radius)
    if not ok:
        return [], False
    _cache_write(key, slim)
    return slim, True


def _fintate_nearby_items(lat, lng, prop_kind, umd="", target_pnu="", cancel_out=None, stats_out=None, radius_m=FINTATE_NEARBY_RADIUS_M):
    """핀테이트 주변 dots → 이 앱의 유사거래 항목(반경 radius_m 이내·동일 유형만. 기본 500m).
    [2026.12.31.4] .50 — 격자 버킷 캐시(7일·최대 150버킷·8MB 상한)를 먼저 본다.
      · 버킷에는 셀 중심 반경 750m bbox dots 와 셀 중심 기준 가까운 다거래 필지 30곳의 전체 거래(최근 7년)가 들어 있다.
      · 조회 결과는 지점 기준 그대로 — 버킷 dots 중 정확히 반경 500m 이내만 걸러 쓴다(버킷 적중 시 외부 호출 0회).
      · 실패(타임아웃·429·비정상 응답) 응답은 버킷에 저장하지 않는다.
    [2027.01.01.20] .86 1번 — radius_m > 500(공장·창고 반경 확장)이면 지점 중심 반경 bbox dots 를
      따로 받아(_fintate_radius_dots · 7일 캐시) 같은 규칙으로 거른다. 500m 버킷 경로는 그대로다.
    stats_out(dict) 이 있으면 캐시 적중·외부 호출 수·크기 통계를 담는다.

    · 토지·단독주택: 콘마켓 유사거래와 같이 대지면적(landArea)을 area·land_extent 로 쓴다.
    · 상업·업무: area 는 건물면적(dots.area), land_extent 는 대지면적(dots.landArea).
      집합상가는 호(구분소유) 단위 거래라 필지 전체 대지면적과 비교할 수 없어 제외한다.
    · 공시지가 배수 계산에 필요한 price_won·land_extent·deal_ymd·lat·lng 를 함께 담는다.
    """
    st = stats_out if isinstance(stats_out, dict) else {}
    st.update({"hit": False, "layer": "miss", "key": "", "ext_calls": 0, "dots_calls": 0,
               "bundles_live": 0, "bundles_live_fail": 0, "dots": 0, "items": 0,
               "saved": False, "stored_bytes": 0, "ms": 0})
    _t0 = time.time()
    if prop_kind not in FINTATE_NEARBY_TYPE:
        return []
    try:
        latf = float(lat); lngf = float(lng)
    except Exception:
        return []
    if not (-90 < latf < 90 and -180 < lngf < 180):
        return []
    try:
        rad = float(radius_m) if radius_m else float(FINTATE_NEARBY_RADIUS_M)
    except Exception:
        rad = float(FINTATE_NEARBY_RADIUS_M)
    use_bucket = abs(rad - float(FINTATE_NEARBY_RADIUS_M)) < 1.0
    st["radius_m"] = int(rad)
    pt = FINTATE_NEARBY_TYPE.get(prop_kind) or ""
    key, clat, clng = _nb_cell_key(pt, latf, lngf)
    st["key"] = key
    # [2026.12.31.18] .64 — refresh=1(↻)은 주변거래 버킷 캐시도 재사용한다(진짜 강제 재조회만 우회).
    force = _is_cache_bypass()
    rec = None
    fetched_now = False
    if use_bucket:
        if not force:
            rec, layer = _nb_bucket_get(key)
            if rec is not None:
                st["hit"] = True
                st["layer"] = layer
        if rec is not None:
            dots = rec.get("dots") or []
        else:
            dots_slim, ok, _dms = _fintate_bbox_dots(pt, clat, clng, NEARBY_CACHE_FETCH_RADIUS_M)
            st["dots_calls"] = 1
            st["ext_calls"] += 1
            st["dots_ok"] = bool(ok)
            if not ok:
                st["ms"] = int(round((time.time() - _t0) * 1000))
                return []
            dots = dots_slim
            rec = {"v": NEARBY_CACHE_REC_V, "pt": pt, "key": key, "clat": round(clat, 6), "clng": round(clng, 6),
                   "r": NEARBY_CACHE_FETCH_RADIUS_M, "ts": time.time(), "dots": dots, "bundles": {}}
            fetched_now = True
        # 다거래 필지 묶음 후보 중심 = 버킷 셀 중심(버킷에 함께 저장해 재조회 비용 0)
        bcenter = (clat, clng)
    else:
        dots, ok = _fintate_radius_dots(pt, latf, lngf, rad)
        st["dots_calls"] = 1
        st["dots_ok"] = bool(ok)
        if not ok:
            st["ms"] = int(round((time.time() - _t0) * 1000))
            return []
        # 반경 확장 조회는 지점 중심 · 필지별 묶음은 pnu 7일 캐시(_fintate_parcel_bundle_ex)를 그대로 쓴다
        bcenter = (latf, lngf)
    st["dots"] = len(dots)
    # ══ [2027.01.01.18] .84 1번 — 공장·창고 주변 실거래 대장 주용도 교차 검증 ══
    #   핀테이트 /api/map/dots?propertyType=INDUSTRIAL 이 근린생활시설·상업·주택 필지를 섞어 내려
    #   866-2(근생) 같은 오분류 거래가 매각가 중앙값을 튀게 했다(합정동 52: 1,276만원/평 → 86.6억).
    #   반경 500m 안 후보 필지의 건축물대장 주용도를 확인해 공장·창고가 아닌 필지(no)·확인 불가(unknown)는
    #   자동 제외한다(확인 불가는 무조건 통과시키지 않는다 — 보수적 처리, stats 로 구분 보고).
    ind_verdicts = {}
    st["ind_checked"] = 0
    st["ind_excluded"] = 0
    st["ind_unverified"] = 0
    if prop_kind == "공장·창고":
        _ind_pnus = []
        for x in dots:
            _p = x.get("pnu") or ""
            if not _p or (target_pnu and _p == target_pnu):
                continue
            _d = _haversine_m(latf, lngf, x.get("lat"), x.get("lon"))
            if _d is None or _d <= 1.0 or _d > rad:
                continue
            if _p not in _ind_pnus:
                _ind_pnus.append(_p)
        if _ind_pnus:
            try:
                with ThreadPoolExecutor(max_workers=min(6, len(_ind_pnus))) as _ex:
                    for _p, _v in zip(_ind_pnus, _ex.map(_fintate_industrial_purps_verdict, _ind_pnus)):
                        ind_verdicts[_p] = _v
            except Exception:
                for _p in _ind_pnus:
                    if _p not in ind_verdicts:
                        ind_verdicts[_p] = _fintate_industrial_purps_verdict(_p)
        st["ind_checked"] = len(ind_verdicts)
        for _v in ind_verdicts.values():
            if _v == "no":
                st["ind_excluded"] += 1
            elif _v != "yes":
                st["ind_unverified"] += 1

    def _ind_ok(pnu):
        """공장·창고 주변 실거래로 쓸 수 있는 필지인가(다른 유형은 그대로 통과)."""
        if prop_kind != "공장·창고":
            return True
        _v = ind_verdicts.get(pnu)
        if _v is None:
            _v = _fintate_industrial_purps_verdict(pnu)
            ind_verdicts[pnu] = _v
        return _v == "yes"

    out = []
    for x in dots:
        pnu = x.get("pnu") or ""
        if target_pnu and pnu == target_pnu:
            continue
        if prop_kind == "공장·창고" and not _ind_ok(pnu):
            continue
        if prop_kind == "상업·업무" and (x.get("structureType") or "") == "집합":
            continue
        m = re.match(r"(\d{4})-(\d{2})-(\d{2})", str(x.get("dealDate") or ""))
        if not m:
            continue
        dist = _haversine_m(latf, lngf, x.get("lat"), x.get("lon"))
        if dist is None or dist <= 1.0 or dist > rad:
            continue
        won = float(x.get("dealAmount") or 0)
        land_area = float(x.get("landArea") or 0)
        b_area = float(x.get("area") or 0)
        if won <= 0:
            continue
        if prop_kind == "토지" and b_area > 0 and land_area > 0 and b_area < land_area * 0.9:
            # 지목 도로 등 특수 필지의 저가 지분거래(거래면적 < 대지면적) 이상치 제외
            continue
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
    # dots 는 필지마다 최신 거래 1건만 주므로, 다거래 필지는 필지 전체 거래(최근 7년)를 붙여 누락된 최근 거래까지
    # 비교사례에 반영한다. [2026.12.31.4] .50 — 후보를 셀(버킷) 중심 기준 가까운 30곳으로 고정해
    #   같은 버킷(같은 동네 다른 지번 포함) 재조회 시 외부 호출 0회로 같은 결과를 낸다.
    cand_center = []
    seen_c = set()
    for x in dots:
        pnu = x.get("pnu") or ""
        if not pnu or pnu in seen_c:
            continue
        if prop_kind == "상업·업무" and (x.get("structureType") or "") == "집합":
            continue
        # [2027.01.01.18] .84 1번 — 공장·창고: 대장 주용도가 공장·창고로 확인된 필지만 다거래 번들을 받는다
        if prop_kind == "공장·창고" and ind_verdicts.get(pnu) != "yes":
            continue
        try:
            if int(x.get("dealCount") or 0) <= 1:
                continue
        except Exception:
            continue
        dc = _haversine_m(bcenter[0], bcenter[1], x.get("lat"), x.get("lon"))
        if dc is None or dc > rad + 250:
            continue
        seen_c.add(pnu)
        cand_center.append((dc, pnu, x.get("lat"), x.get("lon")))
    cand_center.sort(key=lambda t: t[0])
    pick = cand_center[:NEARBY_CACHE_BUNDLE_PICK]
    bundles = rec.get("bundles") if rec is not None else None
    if not isinstance(bundles, dict):
        bundles = {}
        if rec is not None:
            rec["bundles"] = bundles
    missing = [p[1] for p in pick if p[1] not in bundles]
    changed = False
    if missing:
        def _fetch_one(_p):
            _b, _ok, _src = _fintate_parcel_bundle_ex(_p)
            return _p, _b, _ok, _src
        results = []
        try:
            # [2026.12.31.4] .50 — 실측 6스레드 2.3초 → 10스레드 1.4초(모두 200)
            with ThreadPoolExecutor(max_workers=NEARBY_CACHE_BUNDLE_WORKERS) as ex:
                results = list(ex.map(_fetch_one, missing))
        except Exception:
            results = []
        for _p, _b, _ok, _src in results:
            if _src == "http":
                st["ext_calls"] += 1
            if _ok:
                if _src == "http":
                    st["bundles_live"] += 1
                bundles[_p] = _nb_prune_bundle(_b, prop_kind)
                changed = True
            else:
                st["bundles_live_fail"] += 1
    if pick:
        have = {(t.get("f_pnu"), t.get("deal_ymd"), int(round(float(t.get("price_won") or 0)))) for t in out}
        min_ymd = f"{time.localtime().tm_year - 7:04d}-01-01"
        for _cdist, pnu, dlat, dlon in pick:
            dist = _haversine_m(latf, lngf, dlat, dlon)
            if dist is None or dist > rad:
                continue
            if target_pnu and pnu == target_pnu:
                continue
            if prop_kind == "공장·창고" and ind_verdicts.get(pnu) != "yes":
                continue
            bundle = bundles.get(pnu) or {}
            # [2026.12.29.5] 이 필지 추정시세 비교사례 후보 중 해제(취소)로 제외된 거래를 센다
            if cancel_out is not None:
                for crow in bundle.get("cancelled") or []:
                    if FINTATE_KIND_BY_TYPE.get(crow.get("propertyType") or "") != prop_kind:
                        continue
                    cdd = str(crow.get("dealDate") or "")[:10]
                    if not re.match(r"(\d{4})-(\d{2})-(\d{2})", cdd) or cdd < min_ymd:
                        continue
                    try:
                        camt = float(crow.get("dealAmount") or 0)
                    except Exception:
                        camt = 0.0
                    if camt <= 0:
                        continue
                    cancel_out.append({"pnu": pnu, "deal_ymd": cdd, "amount": camt,
                                      "propertyType": crow.get("propertyType") or ""})
            for row in bundle.get("rows") or []:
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
    st["items"] = len(out)
    if use_bucket and rec is not None and (fetched_now or changed):
        res = _nb_bucket_save(rec)
        st["saved"] = bool(res.get("saved"))
        st["stored_bytes"] = int(res.get("stored_bytes") or 0)
        st["save_reason"] = res.get("reason") or ""
    st["ms"] = int(round((time.time() - _t0) * 1000))
    return out


# ── [2027.01.01.20] .86 1번 — 공장·창고 비교사례 반경 단계 확장(500m → 1km → 2km) ──────────────
#   · 반경 500m 안 대장 주용도 검증을 통과한 진짜 공장·창고 거래가 2건 미만이면 1km → 2km 로 넓혀 찾는다.
#   · 2km 까지 넓혀도 2건 미만이면 지금처럼 산정 보류(1건 추정 금지 — compute_valuation 의 2건 하한).
#   · 다른 유형(아파트·빌라·오피스텔·상가·토지)은 이 함수를 쓰지 않아 기존 반경 500m 로직 그대로다.
INDUSTRIAL_NEARBY_MIN_COMPS = 2
INDUSTRIAL_NEARBY_RADII_M = (FINTATE_NEARBY_RADIUS_M, 1000, 2000)


def _fintate_industrial_nearby_items(lat, lng, umd="", target_pnu="", cancel_out=None, stats_out=None):
    """공장·창고 전용 — 반경 500m → 1km → 2km 단계 확장하며 대장 주용도 검증 통과 거래를 모은다.
    반환: 누적 비교사례 목록(가까운 순). 사용한 마지막 반경은 stats_out["industrial_radius_m"] 에 남긴다."""
    st = stats_out if isinstance(stats_out, dict) else {}
    out, seen = [], set()
    used = FINTATE_NEARBY_RADIUS_M
    for rad in INDUSTRIAL_NEARBY_RADII_M:
        used = rad
        try:
            items = _fintate_nearby_items(lat, lng, "공장·창고", umd, target_pnu, cancel_out, stats_out=st, radius_m=rad) or []
        except Exception:
            items = []
        for it in items:
            k = (str(it.get("f_pnu") or it.get("pnu") or ""), str(it.get("deal_ymd") or ""),
                 int(round(float(it.get("price_won") or 0))))
            if k in seen:
                continue
            seen.add(k)
            out.append(it)
        if len(out) >= INDUSTRIAL_NEARBY_MIN_COMPS:
            break
    out.sort(key=lambda t: (float(t.get("dist_m") or 999999), str(t.get("deal_ymd") or "")))
    st["industrial_radius_m"] = int(used)
    st["industrial_expanded"] = bool(used > FINTATE_NEARBY_RADIUS_M)
    st["industrial_comp_count"] = len(out)
    return out


def _fintate_nearby_for_kind(lat, lng, prop_kind, umd="", target_pnu="", cancel_out=None, stats_out=None):
    """유형별 주변 실거래 수집 진입점(단일 출처) — 공장·창고만 반경 단계 확장, 나머지는 기존 500m 그대로."""
    if prop_kind == "공장·창고":
        return _fintate_industrial_nearby_items(lat, lng, umd, target_pnu, cancel_out, stats_out=stats_out)
    return _fintate_nearby_items(lat, lng, prop_kind, umd, target_pnu, cancel_out, stats_out=stats_out)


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
    m = re.search(r"([가-힣]+(?:동|읍|면|리)" + _DONG_GA + r")\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", nm)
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
    pick = cands[:max_danjis]
    rts_list = None
    if pick:
        try:
            with ThreadPoolExecutor(max_workers=min(3, len(pick))) as ex:
                rts_list = list(ex.map(lambda it: zigbang_rt_prices(it.get("id"), "sales", 2), pick))
        except Exception:
            rts_list = None
    for idx, it in enumerate(pick):
        rts = rts_list[idx] if (rts_list is not None and idx < len(rts_list)) else zigbang_rt_prices(it.get("id"), "sales", 2)
        got = 0
        for rt in rts:
            if rt.get("rtDealType", "sales") != "sales" or rt.get("isCancellation"):
                continue
            item = _zb_trade_item(rt, {"name": it.get("name") or "", "local3": "", "bunji": ""})
            item["umd_nm"] = f"반경 {int(round(it.get('_dist', 0) * 1000))}m"
            # [2027.01.01.21] .87 1번 — 단지 대표 좌표(on-danjis lat·lng)로 유사거래 카드 번호 핀 연결
            item["lat"] = it.get("lat"); item["lng"] = it.get("lng")
            out.append(item)
            got += 1
            if got >= 2:
                break
    return out


def _similar_coord_ok(it):
    """[2027.01.01.21] .87 1번 — 유사거래 항목에 실제 좌표(lat·lng)가 있는지(0·빈값 제외)."""
    try:
        la = float((it or {}).get("lat")); ln = float((it or {}).get("lng"))
        return la != 0 and ln != 0 and math.isfinite(la) and math.isfinite(ln)
    except Exception:
        return False


def _similar_norm_name(s):
    """[2027.01.02.1] .88 2번 — 단지명 비교용 정규화 키(공백·괄호·기호 제거)."""
    t = re.sub(r"\([^()]*\)", "", str(s or ""))
    return re.sub(r"[\s·.,\-\[\]()]", "", t).strip()


def _similar_name_keys(it):
    """[2027.01.02.1] .88 2번 — 같은 단지 판정용 이름 키 후보(정규화).
    · name(단지명)과 `사직동 590-3 · 사직2차삼정그린코아`처럼 지번이 붙은 제목에서 `·` 뒤 순수 단지명을 뽑는다."""
    if not isinstance(it, dict):
        return []
    out = []
    for raw in (it.get("name"), it.get("title")):
        s = str(raw or "").strip()
        if not s:
            continue
        if "·" in s:
            s = s.split("·")[-1].strip()
        k = _similar_norm_name(s)
        if k and k not in out:
            out.append(k)
    # `·` 없이 `사직동 590-3 사직2차삼정그린코아`처럼 붙은 제목은 앞 지번 토막을 떼어 본다
    for k in list(out):
        m = re.match(r"^[가-힣]+(?:동|읍|면|리)(?:산)?\d+(?:-\d+)?", k)
        if m and m.end() < len(k):
            rest = k[m.end():]
            if rest and rest not in out:
                out.append(rest)
    return out


def _similar_anagram_key(k):
    """[2027.01.02.1] .88 2번 — `사직2차쌍용예가` ↔ `사직쌍용예가2차`처럼 글자 구성이 같은 단지명을 잇는 보조 키."""
    return "".join(sorted(k or ""))


def _similar_jibun_of(it):
    """[2027.01.02.1] .88 2번 — 유사거래 항목의 (동, 지번). 가려진 지번(`9*`·`1**`)은 None을 돌려준다."""
    if not isinstance(it, dict):
        return None
    jib = str(it.get("jibun") or "").strip()
    umd = str(it.get("umd_nm") or "").strip()
    if re.match(r"^반경", umd):
        umd = ""
    if not jib:
        tt = str(it.get("title") or "")
        if "·" in tt:
            left = tt.split("·")[0].strip()
            m = re.search(r"([가-힣]+(?:동|읍|면|리))\s*(산)?\s*(\d+(?:-\d+)?)\s*$", left)
            if m:
                umd = umd or m.group(1)
                jib = (("산" if m.group(2) else "") + m.group(3))
    if not jib or "*" in jib or not re.search(r"\d", jib):
        return None
    umd = re.sub(r"\s+", "", umd)
    jib = re.sub(r"\s+", "", jib).replace("번지", "")
    return (umd, jib)


def _similar_target_m(lat, lng, near):
    """[2027.01.02.1] .88 2번 — 대상 필지 중심(near)에서 좌표까지 거리(m). near가 없으면 None."""
    if not near:
        return None
    try:
        nla, nln = float(near[0]), float(near[1])
        return math.hypot(float(lat) - nla, float(lng) - nln) * 111320.0
    except Exception:
        return None


_SIMILAR_COORD_MAX_M = 1500.0   # 단지명 매칭 허용 거리(대상 필지 중심에서) — 초읍 등 먼 동명 단지 오매칭 방지
_SIMILAR_JIBUN_MAX_M = 800.0    # 같은 지번인데 기존 좌표가 이보다 멀면 잘못 붙은 좌표로 보고 지번 좌표로 고친다
_SIMILAR_GEO_MAX_CALLS = 4      # 응답 속도를 위해 한 요청에서 지번 지오코딩은 최대 4개 지번만


def _similar_jibun_coord(umd, jibun, addr_hint="", near=None):
    """[2027.01.02.1] .88 2번 — 전체 지번(마스킹 없음) → 좌표.
    ① 사직동 내장 지번좌표(무키·즉시) ② live_cache 캐시 ③ 지오코더(maps CLI→Kakao→VWorld) 순.
    돌려주는 좌표는 대상 필지(near)에서 확인 가능한 거리 안일 때만 채택한다."""
    if not jibun or "*" in jibun:
        return None
    clean_jib = re.sub(r"\s+", "", jibun)
    umd_c = re.sub(r"\s+", "", umd or "")
    # ① 사직동 내장 좌표표(무키)
    if (not umd_c) or umd_c == "사직동":
        pt = _sajik_static_point(clean_jib)
        if pt and _similar_target_m(pt[0], pt[1], near) not in (None,) and (_similar_target_m(pt[0], pt[1], near) or 0) <= 5000.0:
            return (float(pt[0]), float(pt[1]))
    # ② 캐시에 저장된 지번 지오코딩 결과
    hint = str(addr_hint or "").strip()
    region_toks = [t for t in re.split(r"\s+", hint) if t and t != umd_c and not re.search(r"\d", t) and t not in ("번지",)]
    region = " ".join(region_toks[:3]) if region_toks else ""
    q = " ".join([x for x in (region, umd_c, clean_jib) if x]).strip()
    if not umd_c or not q:
        return None
    ckey = "simgeo_v1:" + re.sub(r"\s+", "", q)
    hit = _cache_read(ckey, 30 * 86400)
    if isinstance(hit, dict) and hit.get("lat") and hit.get("lng"):
        return (float(hit["lat"]), float(hit["lng"]))
    # ③ 지오코더 — 주소에 같은 동·지번이 들어오고 대상 필지에서 너무 멀지 않을 때만
    g = None
    try:
        g = _maps_geocode_kr(q)
    except Exception:
        g = None
    if not g:
        return None
    addr = str(g.get("address") or "")
    if umd_c and umd_c not in re.sub(r"\s+", "", addr):
        return None
    m = re.search(r"(\d+(?:-\d+)?)\s*$", addr)
    if m and m.group(1) != clean_jib and not clean_jib.startswith(m.group(1) + "-"):
        return None
    dist = _similar_target_m(g["lat"], g["lng"], near)
    if dist is not None and dist > 5000.0:
        return None
    try:
        _cache_write(ckey, {"lat": float(g["lat"]), "lng": float(g["lng"]), "address": addr})
    except Exception:
        pass
    return (float(g["lat"]), float(g["lng"]))


def _backfill_similar_coords(items, danji_items=None, addr_hint="", near=None, geocode=True):
    """[2027.01.02.1] .88 2번 — 유사거래 좌표 보강 단일 헬퍼(.87 1번 개선).
    ① `·` 앞 지번·뒤 순수 단지명을 분리한 단지명 매칭(공백 제거·정규화, 글자 구성 일치 포함) → 같은 단지 대표 좌표
    ② 그래도 없고 전체 지번이 완전한(마스킹 `*` 없음) 거래는 지번→좌표(사직동 내장표·캐시·지오코더)로 번호 핀 연결
    ③ `9*`·`1**`처럼 지번이 가려져 위치를 알 수 없는 거래에만 `위치 비공개` 유지
    · 단지명 매칭은 대상 필지(near)에서 1.5km 안의 후보만 쓴다(초읍 등 다른 동 동명 단지 오매칭 방지)."""
    items = [it for it in (items or []) if isinstance(it, dict)]
    coord = {}
    coord_far = {}
    for src in (list(items) + [{"name": (d or {}).get("name"), "lat": (d or {}).get("lat"), "lng": (d or {}).get("lng")} for d in (danji_items or [])]):
        if not _similar_coord_ok(src):
            continue
        c = (float(src.get("lat")), float(src.get("lng")))
        for k in _similar_name_keys(src):
            coord.setdefault(k, c)
            coord_far.setdefault(_similar_anagram_key(k), c)
    keys = list(coord.keys())

    def _find_name_coord(it):
        for k in _similar_name_keys(it):
            def _in_range(c):
                dm = _similar_target_m(c[0], c[1], near)
                return dm is None or dm <= _SIMILAR_COORD_MAX_M
            # ① 이름 정확 일치 · ② 글자 구성 일치(사직2차쌍용예가 ↔ 사직쌍용예가2차)
            for c in (coord.get(k), coord_far.get(_similar_anagram_key(k))):
                if c and _in_range(c):
                    return c
            # ③ 부분 포함은 1.5km 안 후보가 한 곳뿐일 때만(예: `삼정그린코아`가 여러 단지에 걸쳐 오매칭되는 것 방지)
            if len(k) >= 2:
                subs = []
                for ck in keys:
                    if len(ck) >= 2 and (k in ck or ck in k):
                        c = coord[ck]
                        if _in_range(c) and not any(abs(c[0] - x[0]) < 1e-6 and abs(c[1] - x[1]) < 1e-6 for x in subs):
                            subs.append(c)
                if len(subs) == 1:
                    return subs[0]
        return None

    out = []
    # ② 지번→좌표가 필요한 항목을 모아 지번별로 한 번만 조회(최대 4개 지번)
    need_jib = {}
    for it in items:
        jb = _similar_jibun_of(it)
        if jb and jb[1] not in need_jib:
            need_jib[jb[1]] = jb
    jib_coord = {}
    if need_jib:
        # ① 사직동 내장 좌표표는 네트워크가 없으니 전부 즉시 채운다(호출 한도와 무관)
        remote_jib = {}
        for j, jb in need_jib.items():
            umd_j = re.sub(r"\s+", "", jb[0] or "")
            if (not umd_j) or umd_j == "사직동":
                pt = _sajik_static_point(j)
                if pt and (_similar_target_m(pt[0], pt[1], near) is None or _similar_target_m(pt[0], pt[1], near) <= 5000.0):
                    jib_coord[j] = (float(pt[0]), float(pt[1])); continue
            remote_jib[j] = jb
        targets = list(remote_jib.items())[:_SIMILAR_GEO_MAX_CALLS] if geocode else []
        if targets:
          try:
            with ThreadPoolExecutor(max_workers=min(4, len(targets))) as ex:
                futs = {j: ex.submit(_similar_jibun_coord, jb[0], jb[1], addr_hint, near) for j, jb in targets}
                for j, fut in futs.items():
                    try:
                        jib_coord[j] = fut.result(timeout=4.0)
                    except Exception:
                        jib_coord[j] = None
          except Exception:
            for j, jb in targets:
                jib_coord[j] = _similar_jibun_coord(jb[0], jb[1], addr_hint, near)
    for it in items:
        jb = _similar_jibun_of(it)
        jib_c = jib_coord.get(jb[1]) if jb else None
        if _similar_coord_ok(it):
            # ② 보강 — 같은 지번의 지번 좌표가 있는데 기존 좌표가 800m 넘게 떨어져 있으면 잘못 붙은 좌표로 보고 고친다
            if jib_c:
                dm = _similar_target_m(it.get("lat"), it.get("lng"), jib_c)
                if dm is not None and dm > _SIMILAR_JIBUN_MAX_M:
                    c = dict(it); c["lat"] = jib_c[0]; c["lng"] = jib_c[1]; out.append(c); continue
            out.append(it); continue
        hit = _find_name_coord(it)
        if hit:
            c = dict(it); c["lat"] = hit[0]; c["lng"] = hit[1]; out.append(c); continue
        if jib_c:
            c = dict(it); c["lat"] = jib_c[0]; c["lng"] = jib_c[1]; out.append(c); continue
        out.append(it)
    return out


def _similar_item_dist_m(it):
    """유사거래 항목이 스스로 밝힌 거리(m) — dist_m 우선, 없으면 umd_nm('반경 350m' / '반경 0.6km')에서 읽는다."""
    try:
        dm = float(it.get("dist_m") or 0)
        if dm > 0:
            return dm
    except Exception:
        pass
    m = re.match(r"^\s*반경\s*([\d.]+)\s*(km|m)", str(it.get("umd_nm") or ""))
    if not m:
        return None
    try:
        v = float(m.group(1))
    except Exception:
        return None
    return v * 1000.0 if m.group(2) == "km" else v


def _similar_display_trades(prop_kind, items, lat, lng, radius_m=None):
    """[2027.01.02.2] .89 1번 — 유사거래 · 아파트 탭 표시용 반경 필터(지도 원·리스트·핀 100% 일치).

    · 아파트만 적용(다른 유형은 지금처럼 서버가 이미 걸러 준 목록 그대로).
    · 좌표가 있는 항목은 실제 거리(Haversine) 기준 반경 이내만 남기고 dist_m(및 '반경 …' 거리 라벨)을
      실제 거리로 다시 쓴다. 좌표가 없는 항목은 항목이 밝힌 거리로 판단하고 거리 정보가 없으면 뺀다.
    · 추정시세 계산에 쓰는 aug['similar_trades'] 원본은 건드리지 않는다(표시용 복사본만 돌려준다).
    """
    try:
        rad = float(radius_m or FINTATE_NEARBY_RADIUS_M)
    except Exception:
        rad = float(FINTATE_NEARBY_RADIUS_M)
    rows = list(items or [])
    if prop_kind != "아파트" or not rows:
        return rows
    try:
        tlat, tlng = float(lat), float(lng)
    except Exception:
        return rows
    if not (-90 < tlat < 90 and -180 < tlng < 180):
        return rows
    out = []
    for it in rows:
        if not isinstance(it, dict):
            continue
        try:
            ilat, ilng = float(it.get("lat")), float(it.get("lng"))
        except Exception:
            ilat = ilng = None
        d = None
        if ilat is not None and ilng is not None and ilat != 0 and ilng != 0 and -90 < ilat < 90 and -180 < ilng < 180:
            d = _haversine_m(tlat, tlng, ilat, ilng)
        if d is not None:
            if d > rad:
                continue
            row = dict(it)
            row["dist_m"] = round(d, 1)
            lab = str(row.get("umd_nm") or "")
            if lab.startswith("반경"):
                row["umd_nm"] = "반경 %dm" % int(round(d))
            out.append(row)
            continue
        dm = _similar_item_dist_m(it)
        if dm is not None and dm <= rad:
            out.append(dict(it))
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


def _fmt_radius_label(radius_m):
    """[2027.01.01.20] .86 1번 — 반경 표기 단일 출처: 1000 이상은 km('1km'·'2km'), 그 아래는 m('500m')."""
    try:
        r = int(round(float(radius_m or FINTATE_NEARBY_RADIUS_M)))
    except Exception:
        r = FINTATE_NEARBY_RADIUS_M
    if r >= 1000 and r % 1000 == 0:
        return "%dkm" % (r // 1000)
    return "%dm" % r


def _compose_similar_meta(prop_kind, similar, apt_live=False, base_sim=False, radius_m=None):
    """[2026.12.28.4] 유사거래 출처·기간 메타 — augment_with_live_trades 와 /api/parcel_tab?tab=similar(전·월세 보강)가 함께 쓴다.
    [2027.01.01.20] .86 1번 — radius_m 을 받아 공장·창고 반경 확장(1km·2km)도 그대로 보여 준다(기본 500m)."""
    try:
        r_m = int(radius_m or FINTATE_NEARBY_RADIUS_M)
    except Exception:
        r_m = FINTATE_NEARBY_RADIUS_M
    r_lbl = _fmt_radius_label(r_m)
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
        sim_src.append("핀테이트 실시간 주변거래(반경 %s)" % r_lbl)
    if sim_has_rent_ft:
        sim_src.append("국토교통부 전·월세 실거래(핀테이트·반경 500m)")
    rent_ref_labels = []
    for t in similar:
        # [2027.01.02.1] .88 1번 — 배지(ref_label) 대신 출처 라벨(ref_source)도 함께 읽는다
        rl = t.get("ref_label") or t.get("ref_source")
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
            similar_meta["note"] = f"핀테이트 공개 API 기준(반경 {r_lbl}) · 국토부 {kind_txt} 실거래"
        else:
            similar_meta["note"] = f"콘마켓 공개 API 기준 · 국토부 {kind_txt} 실거래 일부 누락 가능"
        if r_m > FINTATE_NEARBY_RADIUS_M:
            similar_meta["note"] += f" · 500m에 비교사례가 2건 미만이라 반경 {r_lbl}까지 넓혀 찾았습니다(건축물대장 주용도 공장·창고 확인 거래만)"
    if sim_has_rent:
        base_note = similar_meta.get("note") or f"핀테이트 공개 API 기준(반경 {r_lbl}) · 국토부 {prop_kind} 실거래"
        similar_meta["note"] = base_note + " + 전·월세 실거래" + ((" (" + " · ".join(rent_ref_labels) + ")") if rent_ref_labels else "")
    if prop_kind and prop_kind != "아파트":
        # [2026.12.27.10] 유사거래(콘마켓·핀테이트 주변거래)는 반경 500m — 지도 반경 점선 원 표시 조건
        # [2027.01.01.20] .86 1번 — 공장·창고는 실제로 쓴 반경(500m/1km/2km)을 그대로 내려준다
        similar_meta["radius_m"] = r_m
    return similar_meta


class _DoneFuture:
    """ThreadPoolExecutor 를 만들 수 없을 때 submit 과 같은 인터페이스(result)를 제공하는 즉시 완료 future."""
    __slots__ = ("_value", "_error")

    def __init__(self, fn, args=(), kwargs=None):
        self._value = None
        self._error = None
        try:
            self._value = fn(*args, **(kwargs or {}))
        except Exception as e:  # noqa: BLE001
            self._error = e

    def result(self, timeout=None):
        if self._error is not None:
            raise self._error
        return self._value


def _parallel_submit(pool, futs, key, fn, *a, **k):
    """[2026.12.28.7] 서로 독립적인 외부 호출을 스레드 풀에 백그라운드로 제출한다.
    풀을 만들지 못한 경우에는 즉시 실행한 결과를 같은(result) 인터페이스로 보관해 흐름을 그대로 유지한다.
    [2026.12.29.6] 호출별 소요 ms 를 futs['__timing__'][key] 에 기록해 병목을 식별한다."""
    timing = futs.setdefault("__timing__", {})

    def _timed_run():
        t0 = time.time()
        try:
            return fn(*a, **k)
        finally:
            timing[key] = int(round((time.time() - t0) * 1000))

    if pool is not None:
        try:
            futs[key] = pool.submit(_timed_run)
            return futs[key]
        except Exception:
            pass
    futs[key] = _DoneFuture(_timed_run)
    return futs[key]


def _parallel_result(futs, key, default=None, timeout=30.0):
    """제출한 future 결과를 기다린다. future 가 없으면 default. 예외·타임아웃도 default 로 안전하게 넘긴다.
    [2026.12.29.8] 타임아웃으로 결과를 못 받으면 futs['_live_partial']=True · futs['_live_partial_sources'] 에 key 를 남긴다."""
    f = (futs or {}).get(key)
    if f is None:
        return default
    try:
        v = f.result(timeout=timeout)
    except FuturesTimeoutError:
        try:
            futs["_live_partial"] = True
            futs.setdefault("_live_partial_sources", []).append(key)
        except Exception:
            pass
        return default
    except Exception:
        return default
    return default if v is None else v


# [2026.12.29.6 / 2026.12.29.8] 외부 호출 1곳이 전체를 5~10초 붙잡지 않도록 결과 대기 상한(초)
#   2026.12.29.8 — 2.0 → 3.5초 완화(잠깐 2초를 넘겨 소스가 빠진 채 추정시세 배수가 달라지던 문제) +
#   타임아웃으로 소스가 빠지면 _live_partial 로 표시해 불완전 추정시세를 보여 주거나 SWR 캐시에 저장하지 않는다.
# [2026.12.31.2] .48 — 실측: 핀테이트 주변거래 보강(필지별 건축물대장 묶음 조회)이 4스레드일 때 3.5~4.2초로
#   상한 3.5초를 자주 넘어 시세 보류가 빈발했다 → 묶음 조회 6스레드로 줄여 2.4~3.3초로 낮추고, 경계선 여유를 위해 상한을 4.0초로 둔다.
LIVE_CALL_TIMEOUT_SEC = float(os.environ.get("LIVE_CALL_TIMEOUT_SEC") or 4.0)


def _filter_live_similar_industrial(sim_list, lat, lng, prop_kind, stats=None):
    """[2027.01.01.18] .84 1번 — 공장·창고 유사거래에서 건축물대장 주용도가 공장·창고가 아닌 필지를 자동 제외(단일 헬퍼).

    · 콘마켓·핀테이트 주변거래(반경 500m)에 근린생활시설·상업·업무·주택 필지가 섞여 내려온다
      (예: 합정동 866-2 — 대지 405.7㎡·24.5억이지만 대장 주용도 제1종근린생활시설 → 매각가 중앙값을 1,276만원/평으로 튀게 함).
    · 콘마켓 행은 pnu 가 매핑 id(M-…)라 좌표(lat·lon)로 가장 가까운 핀테이트 dot(≤60m)의 PNU 를 찾아 대장을 확인한다.
    · 대장 결과 비(非)산업("no") → 제외 / 대장이 비어 판단 불가("unknown") → 보수적으로 제외(stats["ind_unverified"]).
    · 필지 PNU 자체를 못 찾은 콘마켓 행은 유지(다른 지역 콘마켓 결과를 지우지 않는다).
    · 다른 유형은 그대로 돌려준다.
    """
    if prop_kind != "공장·창고" or not sim_list:
        return sim_list
    stats = stats if isinstance(stats, dict) else {}
    try:
        dots_ind = _fintate_nearby_dots(lat, lng, prop_kind) or []
    except Exception:
        dots_ind = []
    excl_n = int(stats.get("ind_excluded") or 0)
    unv_n = int(stats.get("ind_unverified") or 0)

    def _pnu_for_live(t):
        for _k in ("pnu", "f_pnu", "cm_pnu"):
            _v = str(t.get(_k) or "")
            if len(_v) == 19 and _v.isdigit():
                return _v
        try:
            _la = float(t.get("lat")); _lo = float(t.get("lng"))
        except Exception:
            return ""
        _best, _bd = "", 1e9
        for _d in dots_ind:
            try:
                _dm = _haversine_m(_la, _lo, float(_d.get("lat")), float(_d.get("lon")))
            except Exception:
                continue
            if _dm < _bd:
                _bd, _best = _dm, str(_d.get("pnu") or "")
        return _best if (_best and _bd <= 60.0) else ""

    kept = []
    for t in sim_list:
        p = _pnu_for_live(t)
        if not p:
            kept.append(t)
            continue
        v = _fintate_industrial_purps_verdict(p)
        if v == "yes":
            kept.append(t)
        elif v == "no":
            excl_n += 1
        else:
            unv_n += 1
    stats["ind_excluded"] = excl_n
    stats["ind_unverified"] = unv_n
    return kept


def augment_with_live_trades(ctx, pnu, lat, lng, land=None, umd="", hint_kind="", danji_items=None, building=None, floors=None, include_rent_similar=True, fintate_detail=None, fintate_detail_checked=False):
    """로컬(사직동·동래구·평산동) 실거래에 전국 실시간(직방 아파트 실거래·콘마켓 유사거래)을 결합한다.
    [2026.12.28.4] include_rent_similar=False(lazy=1 첫 조회)면 유사거래 전·월세 보강(_fintate_rent_similar_items)을
    생략하고, 유사거래 탭을 열 때 /api/parcel_tab?tab=similar 에서 한 번만 보강한다."""
    meta = dict(ctx.get("trades_meta") or {})
    prop_kind = ctx.get("prop_kind") or ""
    local_exact = ctx.get("exact_trades") or []
    local_similar = ctx.get("similar_db") or []
    nearby = ctx.get("nearby_trades") or []
    umd = umd or meta.get("umd") or ""
    basis = meta.get("basis") or ""
    if not basis and prop_kind and building:
        mp = (building or {}).get("main_purps") or ""
        if _is_school_building(building):
            basis = f"건축물대장 주용도({mp or '교육연구시설'}) · 학교 건물"
        elif mp and classify_main_purps(mp) == prop_kind:
            basis = f"건축물대장 주용도({mp})"
    # 주용도가 '공동주택'·'업무시설'처럼 뭉뚱그려진 건물은 층별 주용도(면적 가중)로 연립·다세대/오피스텔을 가른다
    prop_kind, refine_basis = _refine_prop_kind_by_floors(prop_kind, building, pnu, floors=floors, detail=fintate_detail, detail_checked=fintate_detail_checked)
    if refine_basis:
        basis = refine_basis
    # [2026.12.28.7] step3 속도 개선 — 직방 단지·실거래, 핀테이트 필지거래·주변거래, 콘마켓 유사거래처럼
    #   서로 독립적인 외부 호출을 ThreadPoolExecutor 로 동시에 시작해 순차 대기를 없앤다.
    #   결과·정렬·중복 제거 로직은 기존과 동일하고, 각 호출 실패는 기존처럼 빈 값으로 안전하게 폴백한다.
    futs = {}
    pool = None
    try:
        pool = ThreadPoolExecutor(max_workers=6)
    except Exception:
        pool = None
    # [2026.12.29.6] 병렬 대기의 전체 상한 — 첫 대기부터 누적 시간이 아니라 시작 시점 기준 2.0초로 제한
    _live_deadline = time.time() + LIVE_CALL_TIMEOUT_SEC

    def _live_rem():
        return max(0.05, _live_deadline - time.time())
    fintate_kinds = ("상업·업무", "토지", "단독주택", "공장·창고", "연립·다세대", "오피스텔")
    pnu_ok = isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()

    live_meta = {}
    danji = None
    danji_id = None
    live_exact = []
    live_rent_exact = []
    ft_cancel = []  # [2026.12.29.5] 추정시세 비교사례 후보 중 해제(취소)로 제외된 거래
    ft_stats = {}  # [2026.12.31.4] .50 — ft_nearby 버킷 캐시 적중·외부 호출 수 통계

    # 1) 직방: PNU → 아파트 단지 → 실거래 (독립 호출은 백그라운드로 먼저 시작)
    if prop_kind in ("", "아파트"):
        _parallel_submit(pool, futs, "danji_id", zigbang_danji_by_pnu, pnu)
    if pnu_ok and prop_kind in fintate_kinds:
        _parallel_submit(pool, futs, "fintate_trades", _fintate_parcel_trades, pnu)
    if "danji_id" in futs:
        danji_id = _parallel_result(futs, "danji_id", None, timeout=_live_rem())
    if danji_id:
        _parallel_submit(pool, futs, "danji_detail", zigbang_danji_detail_cached, danji_id)
        if prop_kind in ("", "아파트"):
            if not prop_kind:
                prop_kind = "아파트"
                basis = "직방 단지 매칭(지번 PNU)"
            _parallel_submit(pool, futs, "zb_sales", zigbang_rt_prices, danji_id, "sales", 30)
            _parallel_submit(pool, futs, "zb_rent", zigbang_rt_prices, danji_id, "rent", 30)

    # 2) 유형을 알 수 없을 때 토지이음 지목으로 추정
    if not prop_kind:
        jimok = (land or {}).get("jimok") or ""
        land_from_fb = bool((land or {}).get("from_fintate_land"))
        if jimok and jimok != "대":
            prop_kind = "토지"
            basis = (f"핀테이트 공적자료 지목({jimok}) 기준 · 토지이음 백업" if land_from_fb
                     else f"토지이음 지목({jimok}) 기준")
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
        # [2026.12.29.10] 건축물대장 0동(건물 없음)·유형 미확인 필지 — 토지이음이 비어도 핀테이트 공적자료
        #   land(지목·면적·공시지가·용도지역)가 확인되면 토지로 확정한다.
        #   (학교 등 기타 비거래 시설은 prop_kind가 이미 '기타'로 정해져 이 블록에 오지 않는다)
        if not prop_kind and _is_vacant_land_building(building):
            fb_land = land if land_from_fb else None
            if not _fintate_land_has_info(fb_land):
                try:
                    fb_land = _fintate_land_fallback(pnu)
                except Exception:
                    fb_land = None
            if _fintate_land_has_info(fb_land):
                prop_kind = "토지"
                fj = str(fb_land.get("jimok") or "").strip()
                basis = (f"핀테이트 공적자료 지목({fj}) 기준 · 토지이음 백업" if fj
                         else "핀테이트 공적자료(면적·공시지가·용도지역) 기준 · 토지이음 백업")

    # 유형이 정해진 지금, 나머지 외부 조회(직방 평형 확대 · 핀테이트 주변 · 콘마켓 유사)도 백그라운드로 동시에 시작한다.
    if prop_kind == "아파트" and danji_id:
        _parallel_submit(pool, futs, "zb_full", zigbang_rt_prices_full, danji_id, "sales", 100)
    if pnu_ok and lat is not None and lng is not None and prop_kind in FINTATE_NEARBY_TYPE:
        _parallel_submit(pool, futs, "ft_nearby", _fintate_nearby_for_kind, lat, lng, prop_kind, umd, pnu, ft_cancel, stats_out=ft_stats)
    if pnu_ok and lat is not None and lng is not None and prop_kind in ("상업·업무", "토지", "단독주택", "공장·창고"):
        _parallel_submit(pool, futs, "cm_similar", _cm_fetch_similar, pnu, lat, lng,
                         CM_ICON_BY_KIND.get(prop_kind, "all"), 500, 50)

    # 1-계속) 단지 상세·실거래(매매·전월세) 결과 수집 — 단지 조회로 유형이 아파트로 바뀐 경우 포함
    if danji_id:
        danji = _parallel_result(futs, "danji_detail", None, timeout=_live_rem())
        live_meta["danji_id"] = danji_id
        live_meta["danji_name"] = (danji or {}).get("name") or ""
    if danji_id and prop_kind == "아파트":
        rts = _parallel_result(futs, "zb_sales", [], timeout=_live_rem()) or []
        live_exact = [
            _zb_trade_item(rt, danji or {})
            for rt in rts
            if rt.get("rtDealType", "sales") == "sales" and not rt.get("isCancellation")
        ]
        # [2026.12.26.6] 직방 전세·월세 실거래(dealType=rent) — 실거래/매물 탭 전체·매매·전세·월세 필터용
        try:
            rts_rent = _parallel_result(futs, "zb_rent", [], timeout=_live_rem()) or []
            live_rent_exact = [
                _zb_trade_item(rt, danji or {})
                for rt in rts_rent
                if str(rt.get("rtDealType") or "").strip().lower() in ("charter", "rent") and not rt.get("isCancellation")
            ]
        except Exception:
            live_rent_exact = []

    # 2.5) 핀테이트: 전국 필지 실거래 (국토부 토지·상업·업무·단독·연립·오피스텔 원본을 필지에 매칭)
    fintate_exact = []
    fintate_prior = []
    fintate_rows = None
    if pnu_ok and prop_kind in fintate_kinds:
        if "fintate_trades" not in futs:
            _parallel_submit(pool, futs, "fintate_trades", _fintate_parcel_trades, pnu)
        fintate_rows = _parallel_result(futs, "fintate_trades", [], timeout=_live_rem()) or []
        f_jibun = _jibun_from_pnu(pnu)
        f_all = []
        for row in fintate_rows:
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
        # (추정시세 산정 표본에서는 compute_valuation 에서 반드시 제외)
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

    # 2.6) 아파트 평형별 추정시세 확대용 — 국토부 실거래(10년) + 핀테이트 필지거래(전체 기간) + 직방 단지 전체 평형
    #      (최근 20건 컷에 갇히지 않고 단지에 존재하는 모든 전용면적 평형을 잡기 위함)
    apt_full_trades = []
    apt_area_types = None
    if prop_kind == "아파트":
        apt_full_trades.extend(ctx.get("all_exact_trades") or [])
        if pnu_ok:
            try:
                if "fintate_trades" not in futs:
                    _parallel_submit(pool, futs, "fintate_trades", _fintate_parcel_trades, pnu)
                rows_apt = fintate_rows if fintate_rows is not None else (_parallel_result(futs, "fintate_trades", [], timeout=_live_rem()) or [])
                fj = _jibun_from_pnu(pnu)
                for row in rows_apt:
                    item = _fintate_trade_item(row, umd, fj)
                    if item and item.get("kind") == "아파트":
                        apt_full_trades.append(item)
            except Exception:
                pass
        if danji_id:
            try:
                if "zb_full" in futs:
                    zb = _parallel_result(futs, "zb_full", {}, timeout=_live_rem()) or {}
                else:
                    zb = zigbang_rt_prices_full(danji_id, "sales", 100) or {}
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
    if (
        pnu_ok
        and lat is not None and lng is not None
        and prop_kind in ("상업·업무", "토지", "단독주택", "공장·창고")
    ):
        icon = CM_ICON_BY_KIND.get(prop_kind, "all")
        if "cm_similar" in futs:
            rows = _parallel_result(futs, "cm_similar", [], timeout=_live_rem()) or []
        else:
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
        # [2026.12.30.4] .39 — 주소 보강은 표시용(비차단)이라 대상 수와 시간을 묶는다. 28곳×3초(timeout)
        #   ×6스레드면 최악 15초까지 전체 응답이 늘어져 타임아웃 체감의 큰 원인이었다 → 가까운 12곳+최근 4곳,
        #   전체 예산 1.2초(초과분은 같은 동 이름으로 채움). 이미 7일 캐시된 주소는 즉시 반환된다.
        addr_rows = own_rows + sim_rows[:12]
        if len(sim_rows) > 12:
            # 가까운 12건 밖의 최신 거래 일부에도 주소를 붙인다(유사거래 탭에 최신 거래를 함께 보여 주므로)
            seen_ids = {id(r) for r in addr_rows}
            recent_rows = sorted(
                sim_rows,
                key=lambda r: (str(r.get("deal_ymd") or ""), -float(r.get("distance_m") or 0)),
                reverse=True,
            )[:4]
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
                ex = ThreadPoolExecutor(max_workers=6)
                futs_addr = {ex.submit(_cm_parcel_address, t): t for t in targets}
                concurrent.futures.wait(list(futs_addr.keys()), timeout=1.2)
                for f, t in futs_addr.items():
                    if f.done() and not f.cancelled() and f.exception() is None:
                        a = f.result()
                        if a:
                            addrs[t] = a
                ex.shutdown(wait=False)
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
    if (
        pnu_ok
        and lat is not None and lng is not None
        and prop_kind in FINTATE_NEARBY_TYPE
    ):
        if "ft_nearby" in futs:
            try:
                ft_similar = futs["ft_nearby"].result(timeout=_live_rem()) or []
            except FuturesTimeoutError:
                futs["_live_partial"] = True
                futs.setdefault("_live_partial_sources", []).append("ft_nearby")
                ft_similar = []
            except Exception:
                ft_similar = []
        else:
            try:
                ft_similar = _fintate_nearby_for_kind(lat, lng, prop_kind, umd, pnu, ft_cancel, stats_out=ft_stats) or []
            except Exception:
                ft_similar = []
    ft_had = bool(ft_similar)
    cm_had = bool(cm_similar)
    if ft_similar or cm_similar:
        # pnu + 거래일 + 금액 기준 중복 제거(콘마켓은 매핑 id라 거래일+금액+대지면적으로 대조) 후 거리순
        cm_similar = _merge_live_similar(cm_similar, ft_similar)
        cm_similar = _filter_live_similar_industrial(cm_similar, lat, lng, prop_kind, ft_stats)

    # 4) 정확 거래(이 필지)
    if prop_kind == "아파트":
        exact_sales = _merge_exact_trades(live_exact, local_exact, prop_kind)
        if live_rent_exact:
            # 전세·월세는 추정시세 표본에서 자동 제외(prep)되고, 매매 최신 20건 자리를 빼앗지 않도록 뒤에 붙인다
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

    # 4.5) 같은 필지의 이전 건물(유형 불일치) 실거래 — 참고 표시용으로만 덧붙인다(추정시세 표본 제외)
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
    # [2026.12.28.4] lazy=1 첫 조회에서는 이 전·월세 보강을 유사거래 탭을 열 때(/api/parcel_tab?tab=similar)로 미룬다.
    rent_sim = []
    sim_rent_deferred = False
    if prop_kind in ("아파트", "연립·다세대", "오피스텔") and lat is not None and lng is not None:
        if include_rent_similar:
            try:
                rent_sim = _fintate_rent_similar_items(lat, lng, prop_kind, umd=umd, target_pnu=pnu, limit=10, danji_id=danji_id) or []
            except Exception:
                rent_sim = []
        else:
            sim_rent_deferred = True
    if rent_sim:
        similar = list(similar) + rent_sim
    # [2027.01.01.21] .87 1번 — 같은 단지 다른 거래·단지 목록 대표 좌표로 유사거래 좌표 보강
    # [2027.01.02.1] .88 2번 — 지번→좌표 보강에 주소 힌트·대상 좌표(1.5km 거리 검증)를 넘긴다
    _sim_hint = ((ctx.get("found") or {}).get("address") or ctx.get("q") or umd or "")
    _sim_near = (lat, lng) if (lat is not None and lng is not None) else None
    similar = _backfill_similar_coords(similar, danji_items, addr_hint=_sim_hint, near=_sim_near)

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
    # [2026.12.27.8] 실거래 0건 빈 상태는 깔끔하게 한 줄만 — "아래 유사거래·매물을 참고하세요" 문구 제거(유사거래는 유사거래 탭에서)
    elif prop_kind == "상업·업무":
        empty_note = "이 필지의 상업·업무 실거래 내역이 없습니다."
    elif prop_kind == "토지":
        empty_note = "이 필지의 토지 실거래 내역이 없습니다."
    elif prop_kind == "단독주택":
        empty_note = "이 필지의 단독주택 실거래 내역이 없습니다."
    elif prop_kind == "공장·창고":
        empty_note = "이 필지의 공장·창고 실거래 내역이 없습니다."
    elif prop_kind == "연립·다세대":
        empty_note = "이 필지의 연립·다세대 실거래 내역이 없습니다."
    elif prop_kind == "오피스텔":
        empty_note = "이 필지의 오피스텔 실거래 내역이 없습니다."
    else:
        empty_note = "이 필지의 실거래 내역이 없습니다."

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
    elif exact and cm_similar and prop_kind in ("토지", "상업·업무", "단독주택", "공장·창고"):
        # [2026.12.27.8] 실거래 0건 화면의 "※ 아래 유사거래는 …" 안내 삭제 — 실거래가 있을 때만 출처 보강 문구
        if ft_had and cm_had:
            lead = "콘마켓·핀테이트 공개 API 기준 · 국토부 "
        elif ft_had:
            lead = "핀테이트 공개 API 기준 · 국토부 "
        else:
            lead = "콘마켓 공개 API 기준 · 국토부 "
        note_parts.append(f"{lead}{prop_kind} 실거래 일부 누락 가능")
    if exact and prop_kind == "상업·업무" and not local_exact and not fintate_exact:
        # [2026.12.27.8] 실거래 0건 화면의 "지번 마스킹" 안내 삭제 — 실거래가 있을 때만 참고
        note_parts.append("국토부 상업·업무 실거래는 지번이 대부분 마스킹되어 필지 일치 거래가 적을 수 있습니다")
    prev_building_n = sum(1 for t in exact if isinstance(t, dict) and t.get("prev_building"))
    if prev_building_n:
        note_parts.append("같은 필지의 이전 건물(현재 유형과 다른 과거 건물) 실거래는 '참고 · 이전 건물'로 표시하며 추정시세 산정 표본에서 제외합니다")
    if exact and not note_parts:
        note_parts.append("실시간 공개 자료 기준 · 조회 시점에 따라 달라질 수 있음")

    # [2026.12.29.8] 타임아웃으로 일부 외부 실거래 소스가 빠진 '부분 응답'
    _live_partial = bool(futs.get("_live_partial"))
    _live_partial_sources = list(futs.get("_live_partial_sources") or [])
    new_meta = dict(meta)
    new_meta.pop("excluded_cancelled", None)  # [2026.12.29.5] 전체 DB 474건 같은 통계는 페이지에 내리지 않는다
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
        "note": ("※ " + " · ".join(note_parts)) if note_parts else "",
        "live": bool(danji_id or cm_similar or cm_exact or fintate_exact),
        "prev_building_count": prev_building_n,
        "fetched": time.strftime("%Y-%m-%d"),
        "fetched_at": time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600)),
        "partial": _live_partial,
        "partial_sources": _live_partial_sources,
    })

    # 유사거래 출처 (실제로 화면에 실린 항목 기준으로 정직하게)
    # [2027.01.01.20] .86 1번 — 공장·창고만 반경이 확장될 수 있다(used radius 를 그대로 내려 표기·지도 원에 반영)
    try:
        _nearby_radius_m = int(ft_stats.get("industrial_radius_m") or FINTATE_NEARBY_RADIUS_M) if prop_kind == "공장·창고" else FINTATE_NEARBY_RADIUS_M
    except Exception:
        _nearby_radius_m = FINTATE_NEARBY_RADIUS_M
    similar_meta = _compose_similar_meta(prop_kind, similar, apt_live=bool(apt_live), base_sim=bool(base_sim), radius_m=_nearby_radius_m)

    # [2026.12.28.7] 공용 스레드 풀 정리(남은 작업은 결과를 쓰지 않아도 스스로 끝난다)
    if pool is not None:
        try:
            pool.shutdown(wait=False)
        except Exception:
            pass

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
        "sim_rent_deferred": bool(sim_rent_deferred),
        "similar_flags": {"apt_live": bool(apt_live), "base_sim": bool(base_sim)},
        "ft_cancelled_count": len(ft_cancel),
        "ft_cancelled": ft_cancel,
        "live_timing": dict(futs.get("__timing__") or {}),
        "nearby_stats": dict(ft_stats),
        "nearby_radius_m": _nearby_radius_m,
        "live_partial": _live_partial,
        "live_partial_sources": _live_partial_sources,
    }


# ---------------------------------------------------------------------------
# 추정시세 (참고 추정치) — 공시지가 배수 비교 방식 / 아파트 실거래 중앙값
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


# ---- 공시지가 배수 추정시세: 비교사례 필터·가중 규칙 (응답 note에 그대로 설명) ----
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
# [2026.12.28.2] 특수 지목 — 도로·구거·하천 등 공공·제한 지목은 일반 대지 배수로 억지 추정하지 않고 보류한다.
#   (백테스트: 역삼동 693-40 지목 도로 +376% — 1건만 빠도 전체 MdAPE 13.2%→약 11.8%)
SPECIAL_HOLD_JIMOK = ("도로", "구거", "하천", "유지", "제방", "철도용지", "수도용지", "공원", "광장", "묘지", "사적지")
# 농지·임야 등은 거래되지만 대지와 시세가 달라 '참고 · 신뢰도 낮음' 경고와 넓은 신뢰구간을 붙인다.
SPECIAL_CAUTION_JIMOK = ("전", "답", "과수원", "목장용지", "임야", "농지", "염전", "유원지", "학교용지", "종교용지", "주유소용지", "창고용지")
VAL_LOW_AREA_M2 = 20.0
VAL_LOW_COMP_N = 5
VAL_DISCREPANCY_PCT = 0.5
VAL_WIDEN_FRAC = 0.4
VAL_OLD_BLD_AGE = 30
VAL_OLD_BLD_HALF_LIFE = 25.0
VAL_OLD_BLD_FLOOR = 0.05
VAL_UNIT_HALF_LIFE_MONTHS = 18.0
VAL_MIN_AREA_M2 = 10.0
VAL_MIN_PRICE_WON = 20_000_000
VAL_HALF_LIFE_YEARS = 5.0
# [2027.01.02.3] .90 1번 — 토지/건물 분리(원가법 역산)에서 토지 추정이 공시지가 총액 밑으로 내려가는
#   비정상 저가 역산을 막는다. 일반 지목(대·공장용지·창고용지·상업 등)은 공시지가 총액(1.0배)이 토지 최소값.
#   임야·농지(전·답·과수원·목장용지 등)·공공·제한 지목은 제외하고 기존처럼 역산 결과를 그대로 쓴다.
SPLIT_LAND_FLOOR_RATIO = 1.0
SPLIT_LAND_FLOOR_EXCLUDE_JIMOK = tuple(
    j for j in (SPECIAL_HOLD_JIMOK + SPECIAL_CAUTION_JIMOK) if j != "창고용지"
)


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


def _fetch_eum_jiga_rows_ex(pnu: str, _with_marker: bool = False):
    """토지이음 연도별 개별공시지가 → (rows, ok).
    [2026.12.31.18] .64 — ok=False 는 조회 실패(타임아웃·비200·네트워크 오류), ok=True & rows=[] 는 공시지가 자료 없음.
    조회 실패를 '자료 없음'으로 섞으면 비교사례가 조용히 빠져 추정시세가 달라진다(작업2 보류 가드).
    [2026.12.31.19] .65 — _with_marker=True(`_jiga_rows_cached_status` 전용)이면 200 이지만 행이 0개인 응답을
      토지이음의 '조회된 자료가 없습니다' 안내가 있는 경우에만 '자료 없음'으로 보고,
      그 안내가 없는 빈 응답(일시 오류 페이지·빈 본문)은 조회 실패(ok=False)로 올린다 → .64 의 보류 가드로 막힌다."""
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
        if r.status_code != 200:
            return [], False
        _text = r.text or ""
        for ym_raw, p_raw in re.findall(r"<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>", _text, re.S):
            ym_clean = re.sub(r"<[^>]+>|\s+", " ", ym_raw).strip()
            p_digits = re.sub(r"[^\d]", "", p_raw)
            if ym_clean and p_digits:
                rows.append({"ym": ym_clean, "won": int(p_digits)})
        if _with_marker and not rows and EUM_JIGA_EMPTY_MARKER not in _text:
            return [], False
    except Exception:
        return [], False
    rows.sort(key=lambda x: x["ym"])
    return rows, True


# [2026.12.31.19] .65 — 토지이음 연도별 공시지가 무자료 응답의 실제 안내 문구(2026-12-31 실응답 확인: '<td colspan=3>조회된 자료가 없습니다.4018</td>')
EUM_JIGA_EMPTY_MARKER = "조회된 자료가 없습니다"


def _fetch_eum_jiga_rows_status(pnu: str):
    """[2026.12.31.19] .65 — `_jiga_rows_cached_status` 전용 조회.
    `_fetch_eum_jiga_rows_ex` 와 같은 (rows, ok) 계약에, 200 빈 응답이 '자료 없음' 안내도 아니면 ok=False(조회 실패)로 올린다.
    (기존 테스트·호출부가 `_fetch_eum_jiga_rows_ex` 를 1인자 람다로 바꿔 끼우는 경우도 그대로 동작하도록 TypeError 는 그대로 재호출)"""
    try:
        return _fetch_eum_jiga_rows_ex(pnu, _with_marker=True)
    except TypeError:
        return _fetch_eum_jiga_rows_ex(pnu)


def _fetch_eum_jiga_rows(pnu: str):
    """토지이음 연도별 개별공시지가: [{ym: '2026/01', won: 3301000}, ...] 연도 오름차순."""
    return _fetch_eum_jiga_rows_ex(pnu)[0]


def _jiga_rows_cached_status(pnu: str):
    """PNU별 연도별 개별공시지가 → (rows, failed).
    [2026.12.31.5] .51: Supabase 30일 장기 캐시 우선(없으면 로컬 SQLite 캐시).
    [2026.12.31.18] .64 — failed=True 는 토지이음 조회 자체가 실패한 경우(공시지가 자료 없음과 구분)."""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return [], False
    hit_lc = _lc_get("price", pnu)
    if isinstance(hit_lc, dict) and isinstance(hit_lc.get("rows"), list) and hit_lc.get("rows"):
        return [dict(x) for x in hit_lc["rows"] if isinstance(x, dict)], False
    key = f"eum_jiga:{pnu}"
    hit = _cache_read(key, JIGA_TTL_SEC)
    if hit is not None:
        return (hit.get("rows") or []), False
    rows, ok = _fetch_eum_jiga_rows_status(pnu)
    if rows:
        _lc_put("price", pnu, {"rows": rows})
        _cache_write(key, {"rows": rows})
    return rows, (not ok and not rows)


def _jiga_rows_cached(pnu: str):
    """PNU별 연도별 개별공시지가 — [2026.12.31.5] .51: Supabase 30일 장기 캐시 우선(없으면 로컬 SQLite 캐시)."""
    return _jiga_rows_cached_status(pnu)[0]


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


# [2026.12.29.10] 토지이음 빈 응답 필지(농지·임야 등)가 '유형 미확인'으로 빠지지 않도록 핀테이트 land로 빈 토지 필드를 채운다.
FINTATE_LAND_FALLBACK_NOTE = "토지이음 일시 장애로 핀테이트 공적자료 기반 백업 표시"
FINTATE_LAND_FALLBACK_KEYS = ("loc", "jimok", "area", "zone", "road_side", "official_won", "official_ym")
# 이 핵심 칸들이 비어 있을 때만 핀테이트 land 를 조회한다(road_side 등은 원래 비어 있을 수 있어 제외).
FINTATE_LAND_CORE_KEYS = ("jimok", "area", "zone", "official_won", "official_ym")


def _land_eum_url(pnu):
    return (
        f"https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?mode=search&selSido={pnu[:2]}&selSgg={pnu[2:5]}"
        f"&selUmd={pnu[5:8]}&selRi={pnu[8:10]}&landGbn={pnu[10]}&bobn={pnu[11:15]}&bubn={pnu[15:19]}&pnu={pnu}"
    )


def _fintate_land_has_info(fb):
    """핀테이트 공적자료 land 정보(지목·면적·공시지가·용도지역)가 하나라도 확인되는지."""
    if not isinstance(fb, dict):
        return False
    return any(fb.get(k) not in (None, "", 0) for k in ("jimok", "area", "official_won", "zone"))


def _fintate_land_backfill(land, pnu):
    """[2026.12.29.10] 토지이음이 비어 land 필드가 빈 필지에 핀테이트 공적자료 land(지목·면적·공시지가·용도지역)를 보완한다.
    · land 가 None 이면 토지이음 응답과 같은 모양의 dict 를 만들어 채운다.
    · 이미 값이 있는 칸은 건드리지 않는다.
    반환: (보완한 land 또는 원래 값, 보완 여부)
    """
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        return land, False
    cur = dict(land) if isinstance(land, dict) else None
    need = cur is None or any(cur.get(k) in (None, "", 0) for k in FINTATE_LAND_CORE_KEYS)
    if not need:
        return land, False
    fb = _fintate_land_fallback(pnu)
    if not (isinstance(fb, dict) and fb.get("from_fintate") and _fintate_land_has_info(fb)):
        return land, False
    if cur is None:
        cur = {
            "pnu": pnu, "loc": None, "jimok": None, "area": None, "zone": None,
            "road_side": None, "official_won": None, "official_ym": None,
            "trend": None, "trend_labels": None, "fallback_note": None,
            "eum_url": _land_eum_url(pnu),
        }
    filled = False
    filled_official = False
    for k in FINTATE_LAND_FALLBACK_KEYS:
        v = fb.get(k)
        if v not in (None, "", 0) and cur.get(k) in (None, "", 0):
            cur[k] = v
            filled = True
            if k == "official_won":
                filled_official = True
    if not filled:
        return land, False
    # 토지이음 조회가 엉뚱한 PNU(면 코드 등)로 비어 있던 경우도 좌표·지번으로 확인한 PNU로 바로잡는다.
    cur["pnu"] = pnu
    cur["eum_url"] = _land_eum_url(pnu)
    if not cur.get("fallback_note"):
        cur["fallback_note"] = FINTATE_LAND_FALLBACK_NOTE
    cur["from_fintate_land"] = True
    # [2026.12.31.18] .64 — 공시지가가 토지이음이 아닌 핀테이트 폴백값이면 표시(추정시세 보류 가드용).
    if filled_official:
        cur["official_won_fallback"] = True
    return cur, True


def _apply_zone_law_fallback_limits(land):
    """토지이음 조례 상한을 못 받아도 법제처 원문으로 확인한 국토계획법 시행령 기본 상한을 참고값으로 내려준다."""
    if not isinstance(land, dict):
        return land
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
    return land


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
            out["official_won_fallback"] = True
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
    m = re.search(r"([가-힣0-9]+(?:동|읍|면|리)" + _DONG_GA + r")\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", a)
    if m:
        bun = m.group(3)
        ji = m.group(4)
        jb = f"{bun}-{ji}" if ji and ji != "0" else bun
        return f"{m.group(1)} {'산' if m.group(2) else ''}{jb}".strip()
    return a[:24]


def _pnu_from_parcel_address(addr: str, bcode: str):
    """콘마켓 필지 주소 + 대상 필지의 법정동코드(10자리) → 19자리 PNU."""
    m = re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*(산)?\s*(\d{1,4})(?:-(\d{1,4}))?", str(addr or ""))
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
        # 유사거래에 합친 전·월세 항목(deal_type=전세/월세)은 매매 추정시세 표본이 될 수 없다.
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
    # [2026.12.28.2] 최근 거래 가중 — 공동주택(아파트·연립·다세대·오피스텔) 전수 백테스트에서
    #   오래된 저가 거래가 중앙값·이상치 필터를 끌어내려 최근 거래까지 이상치로 버려지던 문제(우동 230-1 −58%, 금곡동 64-8 −42%)를 고쳤다.
    #   ① 24개월 내 2건 이상이면 그 창을 먼저 쓰고(부족 시 60개월 → 최근 8건 → 전체)
    #   ② 이상치 기준·중앙값·사분위를 모두 최근 거래일수록 무겁게(반감기 18개월) 가중해 구한다.
    pool_sorted = sorted(pool, key=lambda x: (x["mi"], str(x["t"].get("deal_day") or "").zfill(2)), reverse=True)
    win = [x for x in pool if latest_mi - x["mi"] <= 24]
    if len(win) < 2:
        win60 = [x for x in pool if latest_mi - x["mi"] <= 60]
        if len(win60) >= 2:
            win = win60
        elif len(pool_sorted) >= 2:
            win = pool_sorted[:8]
        else:
            win = pool_sorted
    win.sort(key=lambda x: (x["mi"], str(x["t"].get("deal_day") or "").zfill(2)), reverse=True)
    ref = win[0]
    ref_area = ref["area"]
    band = [x for x in win if abs(x["area"] - ref_area) <= ref_area * 0.07]
    use = band if len(band) >= 3 else win
    use = use[:10]

    def _recency_w(x):
        return 0.5 ** (max(0, latest_mi - x["mi"]) / VAL_UNIT_HALF_LIFE_MONTHS)

    med0 = _weighted_pct([(x["unit"], _recency_w(x)) for x in use], 0.5)
    kept = [x for x in use if 0.75 * med0 <= x["unit"] <= 1.35 * med0]
    dropped = len(use) - len(kept)
    if len(kept) < 2:
        kept = use
        dropped = 0
    kept = kept[:8]
    weighted = [(x["unit"], _recency_w(x)) for x in kept]
    med = _weighted_pct(weighted, 0.5)
    q1 = _weighted_pct(weighted, 0.25)
    q3 = _weighted_pct(weighted, 0.75)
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
        "comp_radius_m": FINTATE_NEARBY_RADIUS_M,
        "basis": f"최근 거래 면적 {round(ref_area, 1):,}㎡({ref_py:.1f}평) × 평당 실거래가 중앙값 {med:,.0f}만원/평{area_note}",
        # [2027.01.02.3] .90 2번 — 수식·파라미터 없이 3줄 요약(산정 기준 팝업 `📌 별도 항목`).
        "note": (
            "같은 단지 최근 거래의 전용면적 평당 가격 중간값으로 계산했습니다.\n"
            "최근 2년 거래를 우선하고, 적으면 최근 5년 → 최근 거래 8건 → 인근 단지 순으로 넓혀 찾았습니다.\n"
            "오래된 거래일수록 가격에 덜 반영했고, 평당 가격이 크게 벗어난 특수거래는 뺐습니다."
        ),
        "disclaimer": "감정평가액이 아닌 참고용 추정치입니다 (층·향·수리 상태·특수관계 거래 미반영).",
        "reason": "",
    }


# ── [2027.01.02.3] .90 1번 — 용도별(·구조별) 신축단가 단일 기준표 ─────────────────────────
#   출처: 한국부동산원 「2025년도 건물신축단가표 용도별 평균값」(국토교통부 시달, 2025-11 발간)
#     · 근린생활시설 1,920,997원/㎡ (≈635.0만원/평) — 기존 BUILD_COST_REF.official 과 동일
#     · 다가구 주택   2,079,879원/㎡ (≈687.6만원/평)
#     · 공장        1,053,375원/㎡ (≈348.2만원/평 — 시스템 에어컨·승강기 설비비 제외)
#     · 창고          860,857원/㎡ (≈284.6만원/평 — 시스템 에어컨·승강기 설비비 제외)
#   적산법(토지 배수 + 건물 원가법)·원가법 역산(토지/건물 분리)·건물 신축비(팝업 단가 출처)가 모두 이 표 하나를 쓴다.
#   (사업성 분석 공장·창고 표준 단가는 modules/industrial_mode.js OFFICIAL_BUILD 와 같은 값)
NEW_BUILD_UNITS = {
    "commercial": {"label": "근린생활시설", "won_per_m2": 1920997, "man_per_pyeong": 635.0},
    "house": {"label": "다가구 주택", "won_per_m2": 2079879, "man_per_pyeong": 687.6},
    "factory": {"label": "공장", "won_per_m2": 1053375, "man_per_pyeong": 348.2},
    "warehouse": {"label": "창고", "won_per_m2": 860857, "man_per_pyeong": 284.6},
}
NEW_BUILD_SOURCE = "한국부동산원 「2025년도 건물신축단가표 용도별 평균값」"
NEW_BUILD_WAREHOUSE_RE = re.compile(r"(창고|보관|물류|집배송|하역)")
NEW_BUILD_FACTORY_RE = re.compile(r"(공장|제조|정비|수리|가공|조립|인쇄|염색|도장|용접|제재|제분|양조|공작)")


# ── 상가주택(상업·업무 건물 중 주거+상가 혼합) 판별 · 층별 신축단가 분리 ─────────────
SHOP_HOUSE_COM_UNIT = dict(NEW_BUILD_UNITS["commercial"])
SHOP_HOUSE_RES_UNIT = dict(NEW_BUILD_UNITS["house"])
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


def _building_purpose_text(building):
    """건축물대장 건물·동·층의 주용도/기타용도/건물명을 한 문자열로 (공장·창고 용도 판별용)."""
    b = building or {}
    parts = [b.get("main_purps"), b.get("etc_purps"), b.get("bld_nm")]
    for u in (b.get("floor_uses") or []):
        parts.append(u)
    for d in (b.get("dongs") or []):
        parts.append(d.get("main_purps")); parts.append(d.get("etc_purps")); parts.append(d.get("bld_nm"))
        for f in (d.get("floors") or []):
            parts.append(f.get("mainPurps")); parts.append(f.get("etcPurps"))
    return " ".join(str(x or "") for x in parts)


def _new_build_unit(prop_kind, building=None):
    """용도(·구조)에 맞는 신축단가 1개 — 적산법·원가법 역산·건물 신축비 공통 단일 출처.

    · 상업·업무(근린생활시설): 635.0만원/평 (기존 유지)
    · 공장·창고: 용도가 창고면 창고 단가(284.6만원/평), 그 밖(공장·정비공장 등)은 공장 단가(348.2만원/평).
      철골·경량철골 구조의 공장·창고 실무 단가와 같은 표(한국부동산원 2025 용도별 평균값)를 쓴다.
    · 그 밖 유형(단독주택 등)은 기존처럼 근린생활시설 단가를 참고 적용한다(기존 값 유지).
    """
    key = "commercial"
    if prop_kind == "공장·창고":
        txt = _building_purpose_text(building)
        key = "warehouse" if (NEW_BUILD_WAREHOUSE_RE.search(txt) and not NEW_BUILD_FACTORY_RE.search(txt)) else "factory"
    unit = dict(NEW_BUILD_UNITS[key])
    unit["key"] = key
    return unit


def _new_build_unit_note(prop_kind, unit, cost_split=None):
    """신축단가 근거 1줄 — 팝업 `기준 출처`·`단가 출처` 표시용."""
    if cost_split:
        return (f"{NEW_BUILD_SOURCE} — 상가(근린생활시설) {NEW_BUILD_UNITS['commercial']['man_per_pyeong']:g}만원/평 · "
                f"주택(다가구 주택) {NEW_BUILD_UNITS['house']['man_per_pyeong']:g}만원/평, 층별 용도 면적 비율로 분리 계산")
    note = f"{NEW_BUILD_SOURCE} {unit['label']} 평균 {unit['man_per_pyeong']:g}만원/평"
    if prop_kind == "공장·창고":
        note += " (철골·경량철골 공장·창고 기준)"
    elif prop_kind != "상업·업무":
        note += f" · {prop_kind} 참고 적용"
    return note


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
    # [2026.12.28.2] 주거·상가가 둘 다 연면적의 5% 이상일 때만 상가주택으로 본다.
    #   (업무시설 19층 중 66.7㎡ 단독주택 1실처럼 사실상 업무 빌딩을 상가주택으로 묶던 것 방지)
    if tot <= 0 or res_m2 / tot < 0.05 or com_m2 / tot < 0.05:
        return None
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
    """비교사례 필지의 거래연도 기준 감가 반영 건물 추정시세(원가법) 합계."""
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


def _compute_summation_valuation(kept_recs, target_jiga, target_area, prop_kind, building, now_year, shop_house=None, diag=None):
    """적산법(독립 토지 추정 + 건물 원가법 합산):
    비교사례 각각의 (매매가 − 거래 당시 감가 건물가) ÷ 거래연도 공시지가 총액으로 순수 토지 배수를 구하고,
    대상 토지 추정치(대상 공시지가 총액 × 순수 토지 배수 중앙값) + 대상 건물 추정치(원가법)로 합산한다.
    고층·고용적률 건물이 주변 저층 배수 중앙값 때문에 과소평가·토지 0.65배로 왜곡되는 문제를 해결한다.
    [2026.12.31.18] .64 — 비교사례 건축물대장 조회 실패(None)를 '정상 제외'로 섞지 않는다.
      1회 재시도 후에도 실패하면 diag['blocked']=True 를 세우고 None 을 돌려준다(호출부가 partial_blocked 로 보류).
    """
    diag = diag if isinstance(diag, dict) else {}
    diag.clear()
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

    # [2027.01.02.3] .90 1번 — 용도별 신축단가 단일 기준표(NEW_BUILD_UNITS)에서 고른다.
    unit = _new_build_unit(prop_kind, building)
    unit_won_m2 = int(unit["won_per_m2"])
    unit_man_py = (int(unit["man_per_pyeong"]) if float(unit["man_per_pyeong"]).is_integer() else unit["man_per_pyeong"])
    strct_raw = building.get("strct") or ""
    useful_life, strct_label = _useful_life_years(strct_raw)
    age = max(0, int(now_year) - bld_year)
    # [2026.12.28.2] 노후(30년+) 건물은 잔준가치를 더 빠르게 감가한다 — 반감기 25년 지수감가(최소 5%).
    #   백테스트 39건 적산법 비교에서 노후 21건 MdAPE 35.3%→15.6%·전체 13.2%→12.0%(±20% 65.9→67.1%).
    if age >= VAL_OLD_BLD_AGE:
        remain_ratio = max(VAL_OLD_BLD_FLOOR, round(0.5 ** (age / VAL_OLD_BLD_HALF_LIFE), 4))
        remain_rule = f"노후({VAL_OLD_BLD_AGE}년+) 지수감가 (반감기 {VAL_OLD_BLD_HALF_LIFE:g}년 · 최소 {VAL_OLD_BLD_FLOOR*100:g}%)"
    else:
        remain_ratio = max(0.20, round(1.0 - (age / float(useful_life)) * 0.90, 4))
        remain_rule = "정액 감가 (내용연수 기준 · 최소 20%)"
    cost_split = _shop_house_cost_split(shop_house, tot_area)
    if cost_split:
        replacement_new = int(cost_split["total_cost_new"])
    else:
        replacement_new = int(round(tot_area * unit_won_m2))
    bld_est = int(round(replacement_new * remain_ratio))

    # 비교사례의 핀테이트 건축물대장을 병렬 조회(캐시 우선, 없으면 3초 타임아웃)
    pnu_list = []
    seen_p = set()
    skipped_invalid = 0
    for r in kept_recs:
        c = r.get("c") or {}
        p = c.get("pnu") or ""
        if float(c.get("price") or 0) <= 0 or float(c.get("land_extent") or 0) <= 0 or float(r.get("jiga") or 0) <= 0:
            skipped_invalid += 1  # 가격·면적·공시지가 0 — 정상 제외
            continue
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
    # [2026.12.31.18] .64 — 조회 실패(None)는 '정상 제외'가 아니다: 1회 재시도 후에도 실패하면 보류한다.
    det_failed = [p for p in pnu_list if p not in detail_map]
    if det_failed:
        try:
            with ThreadPoolExecutor(max_workers=min(8, len(det_failed))) as ex:
                for p, det in zip(det_failed, ex.map(_fintate_parcel_detail_retry, det_failed)):
                    if det is not None:
                        detail_map[p] = det
        except Exception:
            pass
    det_failed = [p for p in pnu_list if p not in detail_map]
    diag.update({"comp_total": len(kept_recs), "comp_pnu_count": len(pnu_list),
                 "det_failed_count": len(det_failed), "det_failed": det_failed[:12]})
    if det_failed:
        diag["blocked"] = True
        diag["sources"] = ["summation_detail"]
        return None

    land_pairs = []
    skipped_no_pnu = 0
    skipped_implied = 0
    skipped_ratio = 0
    for r in kept_recs:
        c = r.get("c") or {}
        p = c.get("pnu") or ""
        price = float(c.get("price") or 0)
        ext = float(c.get("land_extent") or 0)
        jiga = float(r.get("jiga") or 0)
        if price <= 0 or ext <= 0 or jiga <= 0:
            continue  # skipped_invalid 에서 이미 셈
        if not (len(p) == 19 and p.isdigit()):
            skipped_no_pnu += 1  # 비교사례 PNU 미확인 — 정상 제외
            continue
        det = detail_map.get(p)
        if det is None:
            continue  # 위 det_failed 가드에서 이미 보류 처리
        ym = str(c.get("deal_ym") or "")
        deal_year = int(ym[:4]) if len(ym) >= 4 and ym[:4].isdigit() else int(now_year)
        comp_bld = _comp_bld_est_at_year(det, deal_year, unit_won_m2)
        implied_land = price - comp_bld
        if implied_land <= 0:
            skipped_implied += 1
            continue
        lr = implied_land / (jiga * ext)
        if 0.6 <= lr <= 6.0:
            land_pairs.append((lr, float(r.get("weight") or 1.0)))
        else:
            skipped_ratio += 1
    skipped = skipped_invalid + skipped_no_pnu + skipped_implied + skipped_ratio
    diag.update({"land_pairs": len(land_pairs), "skipped_invalid": skipped_invalid,
                 "skipped_no_pnu": skipped_no_pnu, "skipped_implied": skipped_implied, "skipped_ratio": skipped_ratio})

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
    unit_note = _new_build_unit_note(prop_kind, unit, cost_split)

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
        "land_comp_skipped_detail": {"invalid": skipped_invalid, "no_pnu": skipped_no_pnu,
                                     "implied_land": skipped_implied, "ratio": skipped_ratio},
        "land_det_failed_count": 0,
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
        "bld_remain_rule": remain_rule,
        "bld_new_cost": replacement_new,
        "bld_unit_won_m2": unit_won_m2,
        "bld_unit_man_py": unit_man_py,
        "bld_unit_label": unit["label"],
        "bld_cost_split": cost_split,
        "bld_exceeds_total": False,
        "unit_source": unit_note,
        "note": (
            f"땅값은 주변 비슷한 거래 {len(land_pairs)}건에서 거래 당시 건물값을 뺀 '순수 토지 배수' 중간값({land_med:.2f}배)으로 계산했고, "
            "건물값은 새로 짓는 비용에서 사용 연수만큼 감가상각해 더했습니다."
            + (" 상가·주택이 섞인 건물은 층별 용도 면적 비율로 단가를 나눠 계산했습니다." if cost_split else "")
        ),
    }


def _compute_split_valuation(est_total, target_jiga, target_area, prop_kind, building, now_year, shop_house=None, jimok=""):
    """비교 추정 총액을 토지 추정치 / 건물 추정치(원가법 감가 반영)로 분리 (참고용).

    [2027.01.02.3] .90 1번 — 건물 신축비는 _new_build_unit(용도별 신축단가 단일 표)로 계산한다.
      비교사례가 적어(적산법을 못 쓰고) 빼기 역산을 탔는데 토지 추정이 공시지가 총액 밑으로 내려가면,
      일반 지목에서는 그 값을 보여 주지 않고 토지 = 공시지가 총액(1.0배) 최소값 · 건물 = 총 추정 − 토지 로 보정한다
      (토지 + 건물 = 총 추정 유지). 총 추정이 공시지가 총액보다 낮으면 분리 참고치를 내지 않는다(ok=False, unavailable).
    """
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
            "note": "나대지(토지) 물건으로 총 추정시세 전체가 토지 추정치입니다.",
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
    # [2026.12.28.2] 노후(30년+) 지수감가 — 적산법과 동일 기준
    if age >= VAL_OLD_BLD_AGE:
        remain_ratio = max(VAL_OLD_BLD_FLOOR, round(0.5 ** (age / VAL_OLD_BLD_HALF_LIFE), 4))
        remain_rule = f"노후({VAL_OLD_BLD_AGE}년+) 지수감가 (반감기 {VAL_OLD_BLD_HALF_LIFE:g}년 · 최소 {VAL_OLD_BLD_FLOOR*100:g}%)"
    else:
        remain_ratio = max(0.20, round(1.0 - (age / float(useful_life)) * 0.90, 4))
        remain_rule = "정액 감가 (내용연수 기준 · 최소 20%)"
    unit = _new_build_unit(prop_kind, building)
    unit_won_m2 = int(unit["won_per_m2"])
    unit_man_py = (int(unit["man_per_pyeong"]) if float(unit["man_per_pyeong"]).is_integer() else unit["man_per_pyeong"])
    cost_split = _shop_house_cost_split(shop_house, tot_area)
    if cost_split:
        replacement_new = int(cost_split["total_cost_new"])
    else:
        replacement_new = int(round(tot_area * unit_won_m2))
    bld_est = int(round(replacement_new * remain_ratio))
    raw_land_est = int(round(est_total - bld_est))
    exceed = bld_est > est_total
    land_est = max(0, raw_land_est)
    # [2027.01.02.3] .90 1번 — 비정상 저가 토지 역산 차단
    #   ① 총 추정이 공시지가 총액보다 낮으면 토지·건물 분리 참고치 자체를 내지 않는다(합계를 맞출 수 없음).
    #   ② 일반 지목인데 토지 역산값이 공시지가 총액(1.0배) 밑이면 토지 = 공시지가 총액, 건물 = 총 추정 − 토지.
    if est_total <= jiga_total:
        return {
            "ok": False, "mode": "unavailable",
            "total_est": int(est_total), "jiga_total": jiga_total,
            "reason": "총 추정시세가 공시지가 총액보다 낮아 토지·건물 분리 참고치를 보여 드리지 않습니다.",
        }
    floor_applied = False
    land_floor = int(round(jiga_total * SPLIT_LAND_FLOOR_RATIO))
    if str(jimok or "").strip() not in SPLIT_LAND_FLOOR_EXCLUDE_JIMOK and land_est < land_floor:
        land_est = land_floor
        bld_est = int(est_total - land_floor)
        exceed = False
        floor_applied = True
        remain_pct = round((bld_est / float(replacement_new)) * 100.0, 1) if replacement_new > 0 else 0.0
    else:
        remain_pct = round(remain_ratio * 100.0, 1)
    bld_share = round(min(100.0, (bld_est / float(est_total)) * 100.0), 1)
    land_share = round(max(0.0, 100.0 - bld_share), 1)
    unit_note = _new_build_unit_note(prop_kind, unit, cost_split)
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
        "bld_remain_pct": remain_pct,
        "bld_remain_rule": remain_rule,
        "bld_new_cost": replacement_new,
        "bld_unit_won_m2": unit_won_m2,
        "bld_unit_man_py": unit_man_py,
        "bld_unit_label": unit["label"],
        "bld_floor_applied": floor_applied,
        "bld_cost_split": cost_split,
        "bld_exceeds_total": exceed,
        "unit_source": unit_note,
        "note": (
            "감가 반영 건물가가 비교 추정 총액보다 커서 노후·저평가 또는 거래 표본 확인이 필요합니다."
            if exceed
            else (
                "토지·건물 분리 금액은 토지값이 공시지가 총액보다 낮아지지 않도록 공시지가 총액(1.0배)을 토지 최소값으로 잡고, "
                "총 추정에서 남은 금액을 건물값으로 본 참고치입니다."
                if floor_applied
                else "토지·건물 분리 금액은 총 추정에서 건물 원가법 가액(감가 반영)을 빼서 나눈 참고치입니다."
            )
        ),
    }


def _last_sale_trade_basic(exact_trades, prop_kind=""):
    """[2026.12.28.7] 최근 실거래 → 현재 추정시세 비교 카드용 — 이 필지의 최신 매매 실거래 1건(전세·월세·이전 건물 제외)."""
    best = None
    for t in exact_trades or []:
        if not isinstance(t, dict) or t.get("prev_building"):
            continue
        if str(t.get("deal_type") or "") in ("전세", "월세"):
            continue
        if prop_kind and t.get("kind") and t.get("kind") != prop_kind:
            continue
        amt = _man_from_amount(t.get("deal_amount")) * 10000
        ym = str(t.get("deal_ym") or "")
        if amt <= 0 or not (len(ym) == 6 and ym.isdigit()):
            continue
        if best is None or ym > best["deal_ym"]:
            try:
                area = round(float(t.get("area") or 0), 2)
            except Exception:
                area = 0.0
            best = {
                "deal_ym": ym, "deal_day": str(t.get("deal_day") or ""),
                "deal_amount_won": int(round(amt)), "area": area,
                "floor": str(t.get("floor") or ""), "source": str(t.get("source") or ""),
            }
    return best


def compute_valuation(found, land, building, prop_kind, exact_trades, similar_trades, cm_rows=None, target_pnu=None, floors=None, shop_house=None, apt_full_trades=None, apt_area_types=None, val_excluded_cancelled=0, comp_radius_m=FINTATE_NEARBY_RADIUS_M):
    """매물 추정시세 (참고 추정치). 100% 실제 자료만 사용.

    [2027.01.01.20] .86 1번 — comp_radius_m 은 공장·창고 반경 확장(500m→1km→2km) 시 실제로 쓴 반경.
      화면(산정 기준·배지)에 `반경 ○km 기준`으로 솔직하게 표시하도록 결과에 그대로 담는다.

    - 상업·업무 / 토지 / 단독주택: 공시지가 배수 비교 (거래 당시 공시지가 대비 매매가 배수)
        ratio = 사례 매매가 ÷ (사례 거래연도 개별공시지가 × 사례 대지면적)
        추정시세 = 대상 개별공시지가 × 대상 대지면적 × 최근·유사급지 사례의 가중 중앙값 배수
        · 최근 7년 우선(부족하면 10년 → 전체), 오래된 거래는 가중치를 낮춤(반감기 5년)
        · 공시지가 급지가 대상의 0.5~2.0배를 벗어난 사례·이상치·특수거래는 제외
    - 아파트: 최근 실거래 평당가 중앙값 × 최근 거래 면적
    - 상가주택(상업·업무 건물 중 주거+상가 혼합): 적산법 건물값을 층별 용도 면적 비율로
      상가 면적 × 근린생활시설 단가 / 주택 면적 × 다가구 주택 단가로 나눠 계산
    """
    if shop_house is None and floors:
        shop_house = _shop_house_info(prop_kind, building, floors)
    # 같은 필지의 '이전 건물'(유형 불일치) 실거래는 실거래 탭 참고 표시용이며, 추정시세 산정 표본에서는 반드시 제외한다.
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
            f"'{prop_kind}' 용도는 이 추정시세 방식(토지·단독/다가구·상업/업무·공장/창고·아파트·연립/다세대·오피스텔)의 대상이 아니어서 추정시세를 계산하지 않았습니다."
            if prop_kind else "물건 유형을 확인하지 못해 추정시세를 계산하지 않았습니다."
        )
        return {"ok": False, "method": "none", "badge": "추정시세 산정 보류", "reason": reason, "disclaimer": disclaimer,
                "target_lat": target_lat, "target_lng": target_lng}

    if prop_kind in ("아파트", "연립·다세대", "오피스텔"):
        tcoord = (target_lat, target_lng) if (target_lat and target_lng) else None
        apt = _apt_valuation(exact_trades, similar_trades, prop_kind=prop_kind, target_coord=tcoord)
        if apt:
            apt["target_lat"] = target_lat
            apt["target_lng"] = target_lng
            apt["shop_house"] = None
            # 다평형 공동주택(아파트 등): 전용면적 그룹(평형)별 추정시세 요약 — 평형 선택 칩·산정 기준 팝업 연동용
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
            # [2026.12.28.7] 최근 실거래 → 현재 추정시세 비교 카드용 최신 매매 실거래
            try:
                apt["last_sale_trade"] = _last_sale_trade_basic(exact_trades, prop_kind)
            except Exception:
                apt["last_sale_trade"] = None
            return apt
        method_key = "apt_recent_median" if prop_kind == "아파트" else "unit_recent_median"
        return {"ok": False, "method": method_key, "badge": "추정시세 산정 보류", "reason": f"최근 {prop_kind} 실거래(면적·금액) 자료가 부족해 추정시세를 계산하지 않았습니다.", "disclaimer": disclaimer,
                "target_lat": target_lat, "target_lng": target_lng, "shop_house": None}

    # ---- 공시지가 배수 비교 (상업·업무 · 토지) ----
    target_jiga = None
    target_jiga_ym = ""
    # [2026.12.31.18] .64 — 대상 공시지가가 토지이음이 아닌 핀테이트 폴백값이면 그 값으로 추정시세를 확정하지 않는다(보류).
    target_jiga_fallback = bool((land or {}).get("official_won_fallback"))
    if land and land.get("official_won"):
        target_jiga = int(land["official_won"])
        target_jiga_ym = land.get("official_ym") or ""
    if target_jiga is None and target_pnu:
        trows, _tfail = _jiga_rows_cached_status(target_pnu)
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
            if basic.get("official_won_fallback"):
                target_jiga_fallback = True
        if target_area <= 0 and basic.get("area"):
            target_area = float(basic["area"])

    if not target_jiga or target_area <= 0:
        return {
            "ok": False, "method": "jiga_ratio", "badge": "추정시세 산정 보류",
            "reason": "대상 필지의 개별공시지가 또는 대지면적을 확인하지 못해 추정시세를 계산하지 않았습니다.",
            "disclaimer": disclaimer,
            "target_lat": target_lat, "target_lng": target_lng, "shop_house": shop_house or None,
        }

    # [2026.12.28.2] 특수 지목 보류 — 도로·구거·하천 등 공공·제한 지목은 일반 대지 배수로 억지 추정하지 않는다.
    jimok_t = str((land or {}).get("jimok") or "").strip()
    if prop_kind == "토지" and jimok_t in SPECIAL_HOLD_JIMOK:
        return {
            "ok": False, "method": "jiga_ratio", "badge": "추정시세 산정 보류",
            "reason": f"지목이 '{jimok_t}'인 필지는 공공용지·제한 지목이라 일반 대지 시세(공시지가 배수)로 추정하지 않습니다.",
            "held": {"code": "special_jimok", "jimok": jimok_t},
            "special_jimok": jimok_t, "jimok": jimok_t,
            "target_jiga": target_jiga, "target_jiga_ym": target_jiga_ym, "target_area": round(target_area, 1),
            "target_lat": target_lat, "target_lng": target_lng, "shop_house": shop_house or None,
            "disclaimer": disclaimer,
        }

    # [2026.12.31.18] .64 — 대상 공시지가를 토지이음에서 못 받아 폴백값으로 메워진 경우는 숫자를 확정하지 않고 보류한다.
    if target_jiga_fallback:
        return _partial_blocked_valuation(["target_jiga"])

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
        m = re.search(r"([가-힣]+(?:시|군|구))\s+([가-힣0-9]+(?:동|읍|면)" + _DONG_GA + r")(?![가-힣])", addr or "")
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
        addr = nm if re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*(?:산\s*)?\d", nm) else ""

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
            # [2026.12.31.2] .48 — 콘마켓 필지주소 조회(후보 15~20곳) 6 → 10스레드
            with ThreadPoolExecutor(max_workers=10) as ex:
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
        jiga_failed_map = {}
        if resolved:
            _rp = list(dict.fromkeys(c["pnu"] for c in resolved))
            try:
                # 공시지가 조회(토지이음)는 후보가 30건까지 늘어날 수 있어 동시 조회로 응답 시간을 지킨다
                # [2026.12.31.2] .48 — ① 뒤에서 적산법(_compute_summation_valuation)이 다시 조회할 비교사례 핀테이트 건축물대장을
                #   미리 받아 두고(순차 2차 대기 제거 · 7일 캐시 재사용), ② 토지이음(공시지가)과 핀테이트(건축물대장)는
                #   서로 다른 호스트라 각각 전용 풀로 동시에 출발시킨다(한 풀을 나눠 쓰면 배치가 두 번 돌아 2배 느림).
                # [2026.12.31.18] .64 — 공시지가 조회 실패(타임아웃·비200)를 '자료 없음'과 구분해 jiga_failed_map 에 남긴다.
                with ThreadPoolExecutor(max_workers=12) as ex_jiga, ThreadPoolExecutor(max_workers=12) as ex_det:
                    _f_jiga = {p: ex_jiga.submit(_jiga_rows_cached_status, p) for p in _rp}
                    _f_det = {p: ex_det.submit(_fintate_parcel_detail, p) for p in _rp}
                    for p in _rp:
                        try:
                            _rows, _failed = _f_jiga[p].result()
                        except Exception:
                            _rows, _failed = [], True
                        jiga_map[p] = _rows or []
                        jiga_failed_map[p] = bool(_failed) and not jiga_map[p]
                    for p in _rp:
                        try:
                            _f_det[p].result()
                        except Exception:
                            pass
            except Exception:
                for c in resolved:
                    if c["pnu"] not in jiga_map:
                        try:
                            _rows, _failed = _jiga_rows_cached_status(c["pnu"])
                        except Exception:
                            _rows, _failed = [], True
                        jiga_map[c["pnu"]] = _rows or []
                        jiga_failed_map[c["pnu"]] = bool(_failed) and not jiga_map[c["pnu"]]
        for c in resolved:
            rows = jiga_map.get(c["pnu"]) or []
            ym = c["deal_ym"]
            year = ym[:4]
            jiga, jiga_ym, used_year = _jiga_at_year(rows, year)
            rec = {
                "c": c, "no_jiga": not bool(jiga), "jiga_failed": bool(jiga_failed_map.get(c["pnu"])) and not rows,
                "jiga": jiga, "jiga_ym": jiga_ym,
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
    no_jiga_failed = sum(1 for r in records if r.get("jiga_failed"))
    # [2026.12.31.18] .64 — 비교사례 공시지가 '조회 실패'를 자료 없음으로 섞지 않는다:
    #   선택 창 안에 조회 실패 사례가 하나라도 있으면 그 값으로 추정시세를 확정하지 않는다(보류 · SWR 미저장).
    _fail_window = float(sel["years"]) if sel else 99999.0
    _jiga_failed_in_window = sum(1 for r in records if r.get("jiga_failed") and float(r.get("age") or 0) <= _fail_window)
    if _jiga_failed_in_window > 0:
        return _partial_blocked_valuation(["comp_jiga"])
    if not sel:
        dr_all = sum(1 for r in records if (not r.get("no_jiga")) and r.get("ratio_out"))
        ds_all = sum(1 for r in records if (not r.get("no_jiga")) and (not r.get("ratio_out")) and r.get("special"))
        _rad_txt = _fmt_radius_label(comp_radius_m)
        _scope = (f"반경 {_rad_txt}까지 넓혀도" if int(comp_radius_m or 0) > FINTATE_NEARBY_RADIUS_M else "")
        reason = (
            f"{_scope}비교사례가 2건 미만이라 공시지가 배수 추정시세를 계산하지 않았습니다 "
            f"(조회 {probed}건 · 공시지가 조회 실패 {no_jiga}건 · 이상치 제외 {dr_all + ds_all}건)."
        )
        out = {
            "ok": False, "method": "jiga_ratio", "badge": "추정시세 산정 보류",
            "reason": reason, "dropped_count": dr_all + ds_all, "comp_count": 0,
            "val_excluded_cancelled": int(val_excluded_cancelled or 0),
            "candidate_count": probed, "no_jiga_count": no_jiga, "no_jiga_failed_count": no_jiga_failed,
            "target_jiga": target_jiga, "target_jiga_ym": target_jiga_ym, "target_area": round(target_area, 1),
            "comp_radius_m": int(comp_radius_m or FINTATE_NEARBY_RADIUS_M),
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
    # [2027.01.02.3] .90 2번 — 산정 기준 팝업 `📌 별도 항목` 설명은 수식·내부 서비스명(콘마켓 등)·과도한 파라미터 없이
    #   일반 사용자가 바로 읽는 3~4줄 요약만 남긴다. 반경 확장·비교 건수(basis)·이상치 제외 건수·참고용 고지는
    #   각각 짧은 1줄씩 그대로 보여 준다(map.js 별도 항목 카드).
    sel_line = (
        "비슷한 지역·비슷한 크기의 최근 거래를 우선했고, 오래되거나 공시지가 수준이 너무 다른 거래, "
        "특수한 사정이 있는 거래, 너무 작은 거래는 뺐습니다."
        + (" 비교사례가 적어 공시지가 수준 기준은 조금 완화했습니다." if sel["relaxed"] else "")
    )
    if prop_kind == "토지":
        _tlines = [
            "추정시세는 이 땅의 공시지가 총액(공시지가 × 대지면적)에 주변 비슷한 거래에서 구한 '공시지가 대비 배수' 중간값을 곱해 계산했습니다.",
            sel_line,
            "대지면적보다 작은 지분거래는 뺐습니다.",
        ]
        if jimok_t in (SPECIAL_HOLD_JIMOK + SPECIAL_CAUTION_JIMOK):
            _tlines.append(f"지목이 '{jimok_t}'인 땅은 대지와 시세가 달라 참고값으로만 보여 드립니다.")
        note = "\n".join(_tlines)
    else:
        note = ""  # 적산법/원가법 결과에 맞춰 아래에서 3~4줄로 조립
    bld_year = 0
    if building:
        try:
            bld_year = int(str(building.get("approval_year") or "")[:4] or str(building.get("use_apr_day") or "")[:4] or 0)
        except Exception:
            bld_year = 0
    legacy_est_total = est_total
    _sum_diag = {}
    summation = _compute_summation_valuation(sel["kept"], target_jiga, target_area, prop_kind, building, now_tm.tm_year, shop_house=shop_house, diag=_sum_diag)
    if _sum_diag.get("blocked"):
        # [2026.12.31.18] .64 — 비교사례 건축물대장을 끝내 못 받아 적산법 값을 확정할 수 없다 → 보류(호출부가 partial_blocked 로 처리)
        return _partial_blocked_valuation(_sum_diag.get("sources") or ["summation_detail"])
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
        note = summation["note"] + "\n" + sel_line
    else:
        split = _compute_split_valuation(est_total, target_jiga, target_area, prop_kind, building, now_tm.tm_year, shop_house=shop_house, jimok=jimok_t)
        badge_txt = f"공시지가 배수 비교 ({med:.2f}배 · {window_txt} {len(comps)}건)"
        method_lbl = "공시지가 배수 비교"
        _lines = ["추정시세는 이 땅의 공시지가 총액(공시지가 × 대지면적)에 주변 비슷한 거래에서 구한 '공시지가 대비 배수' 중간값을 곱해 계산했습니다."]
        if split and split.get("ok"):
            _lines.append(split.get("note") or "")
        elif split and split.get("mode") == "unavailable":
            _lines.append(split.get("reason") or "")
        _lines.append(sel_line)
        if building and bld_year and now_tm.tm_year - bld_year >= 30:
            _lines.append("노후 건물은 따로 감정하지 않고 매매가에 포함해 계산했습니다.")
        note = "\n".join([x for x in _lines if x])
    # [2027.01.01.20] .86 1번 — 공장·창고 반경 확장(1km·2km) 시 쓴 반경을 배지·설명에 솔직하게 표시
    _used_radius_m = int(comp_radius_m or FINTATE_NEARBY_RADIUS_M)
    if _used_radius_m > FINTATE_NEARBY_RADIUS_M:
        _rad_lbl = _fmt_radius_label(_used_radius_m)
        badge_txt += f" · 반경 {_rad_lbl} 기준"
        note = note + "\n"
        note += (f" 반경 500m에 공장·창고 비교사례가 2건 미만이라 반경 {_rad_lbl}까지 넓혀 찾았고, "
                 f"건축물대장 주용도가 공장·창고로 확인된 거래만 썼습니다.")
    # ── [2026.12.28.2] 추정시세 신뢰도 경고 배지 · 신뢰구간 확장 ────────────────
    warnings = []
    discrepancy = None
    ci_low, ci_high = est_low, est_high

    def _widen_ci(frac=VAL_WIDEN_FRAC):
        nonlocal ci_low, ci_high
        ci_low = min(ci_low, int(round(est_total * (1.0 - frac))))
        ci_high = max(ci_high, int(round(est_total * (1.0 + frac))))

    if prop_kind == "토지" and jimok_t in SPECIAL_CAUTION_JIMOK:
        warnings.append({
            "code": "special_jimok", "label": f"특수 지목({jimok_t}) · 참고",
            "text": (
                f"지목이 '{jimok_t}'인 농지·임야 등은 대지와 시세가 달라 일반 대지 배수로 계산한 참고값입니다. "
                "신뢰구간을 넓혔습니다."
            ),
        })
        _widen_ci()

    if target_area < VAL_LOW_AREA_M2:
        warnings.append({
            "code": "small_parcel", "label": "초소형 필지 · 신뢰도 낮음",
            "text": (
                f"대지면적이 {target_area:g}㎡로 {VAL_LOW_AREA_M2:g}㎡ 미만이라 ㎡당 가격 변동이 큽니다. "
                "신뢰구간을 넓혔습니다."
            ),
        })
        _widen_ci()

    if len(comps) < VAL_LOW_COMP_N:
        warnings.append({
            "code": "few_comps", "label": "비교사례 부족 · 신뢰도 낮음",
            "text": f"비교사례가 {len(comps)}건뿐이라 표본이 적습니다. 신뢰구간을 넓혔습니다.",
        })
        _widen_ci()

    # 당해 필지 최근 실거래(자기거래)의 공시지가 배수가 동네 중앙값과 ±50% 이상 벌어지면 괴리 경고
    own = None
    own_trade = None
    for t in exact_trades or []:
        if not isinstance(t, dict) or t.get("prev_building"):
            continue
        if str(t.get("deal_type") or "") in ("전세", "월세"):
            continue
        if prop_kind and t.get("kind") and t.get("kind") != prop_kind:
            continue
        amt = _man_from_amount(t.get("deal_amount")) * 10000
        ym = str(t.get("deal_ym") or "")
        yr = ym[:4]
        if amt <= 0 or not (len(yr) == 4 and yr.isdigit()):
            continue
        jg = None
        jg_ym = ""
        jg_used = None
        if target_rows:
            try:
                jg, jg_ym, jg_used = _jiga_at_year(target_rows, yr)
            except Exception:
                jg = None
        # [2026.12.28.7] 거래 당시 공시지가 이력이 없으면 현재 공시지가로 대신 계산하되,
        #   비교 카드에는 '거래 당시 공시지가'를 지어내지 않도록 None 으로 남긴다.
        jg_fallback = not bool(jg)
        if not jg:
            jg = target_jiga
        if not jg:
            continue
        r = amt / (jg * target_area)
        if own is None or ym > own[0]:
            own = (ym, r, amt, jg_ym)
            try:
                ar_t = round(float(t.get("area") or 0), 2)
            except Exception:
                ar_t = 0.0
            own_trade = {
                "deal_ym": ym, "deal_day": str(t.get("deal_day") or ""),
                "deal_amount_won": int(round(amt)), "area": ar_t,
                "floor": str(t.get("floor") or ""), "source": str(t.get("source") or ""),
                # 공시지가 이력이 없어 현재 공시지가로 대신 계산한 경우, '거래 당시 배수'를 지어내지 않도록 None 으로 둔다
                "ratio_at_trade": (None if jg_fallback else round(r, 2)),
                "jiga_at_trade": (None if jg_fallback else int(jg)),
                "jiga_at_trade_ym": ("" if jg_fallback else str(jg_ym or "")),
                "jiga_at_trade_year": (None if jg_fallback else jg_used),
            }
    if own and med and med > 0:
        ym_o, tr, amt_o, jym_o = own
        diff_pct = (tr / med - 1.0) * 100.0
        if abs(diff_pct) >= VAL_DISCREPANCY_PCT * 100.0:
            discrepancy = {
                "target_ratio": round(tr, 2), "median_ratio": round(med, 2),
                "diff_pct": round(diff_pct, 1), "deal_ym": ym_o, "deal_amount_won": int(round(amt_o)),
                "jiga_ym": jym_o,
            }
            warnings.append({
                "code": "discrepancy", "label": "특수 가치 · 동네 평균 대비 배수 차이 큼",
                "text": (
                    f"이 필지 최근 거래({ym_o[:4]}년)는 공시지가의 {tr:.2f}배로 동네 비교사례 중앙값 {med:.2f}배보다 "
                    f"{abs(diff_pct):.0f}% {'높' if diff_pct > 0 else '낮'}습니다. 고층·고밀도·개발 기대 등 특수 사정이 반영됐을 수 있어 "
                    "신뢰구간을 넓혔습니다."
                ),
            })
            _widen_ci()

    # 집합건물(호실·지분) 거래가 실거래에 섞여 있으면 필지 전체 추정시세와 비교 불가 안내
    if building and float(building.get("tot_area") or 0) > 0:
        _tot = float(building.get("tot_area") or 0)
        _unit_tr = False
        for t in exact_trades or []:
            if not isinstance(t, dict) or t.get("prev_building"):
                continue
            if str(t.get("deal_type") or "") in ("전세", "월세"):
                continue
            try:
                a = float(t.get("area") or 0)
            except Exception:
                a = 0.0
            if a > 0 and a < _tot * 0.6:
                _unit_tr = True
                break
        if _unit_tr:
            warnings.append({
                "code": "unit_trade", "label": "호실 거래 · 필지 전체 추정시세와 비교 불가",
                "text": "실거래에 건물 일부(호실·지분) 거래가 있습니다. 이 추정시세는 필지·건물 전체 기준이라 호실 거래가와 직접 비교할 수 없습니다.",
            })

    # [2027.01.02.3] .90 2번 — 경고 문구는 팝업 `⚠ 추정시세 신뢰도 · 주의` 카드에서 따로 보여 주므로
    #   `📌 별도 항목` 설명(note)에는 다시 붙이지 않는다(3~4줄 요약 유지).
    est_low, est_high = ci_low, ci_high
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
        # [2026.12.27.12] 산정 기준 팝업이 실제 필터 값을 그대로 설명할 수 있게 노출
        "ratio_floor": ratio_lo,
        "ratio_cap": VAL_RATIO_HI,
        "min_area_m2": VAL_MIN_AREA_M2,
        "min_price_won": VAL_MIN_PRICE_WON,
        "comp_radius_m": _used_radius_m,
        "weight_rule": f"0.5^(경과연수/{VAL_HALF_LIFE_YEARS:g}년) × 1/(1+|ln(대상면적/사례면적)|) 가중 중앙값",
        "candidate_count": probed,
        "self_excluded_count": self_excluded,
        "dropped_count": sel["drop_ratio"] + sel["drop_special"],
        "ratio_outlier_count": sel["drop_ratio"],
        "special_excluded_count": sel["drop_special"],
        # [2026.12.29.5] 이 필지 추정시세 비교사례 후보 중 해제·취소로 제외된 건수 (0이면 화면에 표시하지 않는다)
        "val_excluded_cancelled": int(val_excluded_cancelled or 0),
        "grade_excluded_count": sel["grade_excluded"],
        "no_jiga_count": no_jiga,
        "no_jiga_failed_count": no_jiga_failed,
        "basis": basis,
        "note": note,
        "disclaimer": disclaimer,
        "reason": "",
        "warnings": warnings,
        "discrepancy": discrepancy,
        # [2026.12.28.7] 최근 실거래 → 현재 추정시세 비교 카드용 — 최신 매매 실거래의 거래 당시 공시지가·배수
        "last_sale_trade": own_trade,
        "jimok": jimok_t,
        "special_jimok": (jimok_t if (prop_kind == "토지" and jimok_t in (SPECIAL_HOLD_JIMOK + SPECIAL_CAUTION_JIMOK)) else ""),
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


def _no_listing_meta(prop_kind: str = ""):
    """[2026.12.27.11] 직방 연동 완료 유형은 '현재 등록된 직방 매물이 없습니다.'로 정확히 안내.
    토지·공장·창고는 직방 미지원 유형이라 확인처를 안내하고, 미확인 유형만 기존 안전 문구를 쓴다."""
    if prop_kind == "토지":
        note = "직방에서 토지 매물은 지원하지 않습니다. 네이버 부동산·콘마켓에서 확인하세요."
    elif prop_kind == "공장·창고":
        note = "직방에서 공장·창고 매물은 지원하지 않습니다. 네이버 부동산·콘마켓에서 확인하세요."
    elif prop_kind in ("아파트", "연립·다세대", "오피스텔", "단독주택", "상가주택", "상업·업무"):
        note = "현재 등록된 직방 매물이 없습니다."
    elif prop_kind == "기타":
        note = "학교·공공시설 등은 공개 매물 자동 연동 대상이 아닙니다."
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
    · listings: 직방 상가·점포 매물 중 반경 500m 안 참고 매물([2027.01.02.2] .89 2번 — 300m → 500m)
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
    raw = _zigbang_store_listings(lat, lng, radius=APT_SHOP_LISTING_RADIUS_M) or []
    raw = sorted(raw, key=lambda x: (x.get("_dist_m") if x.get("_dist_m") is not None else 99999))
    for it in raw:
        d = it.get("_dist_m")
        if d is None or d > APT_SHOP_LISTING_RADIUS_M:
            continue
        row = _map_store_listing(it)
        row["dist_m"] = round(float(d), 1)
        listings.append(row)
    listings = listings[:6]
    # 인근 상가 실거래 — 핀테이트 주변 상업·업무 매매 실거래(반경 500m).
    #   [2026.12.27.10] 유사거래 탭 [🏪 단지 내 상가] 보기로 이동(인근 참고 거래).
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
    # [2026.12.27.10] 이 필지(단지)의 직접 상가 실거래 — 같은 PNU 필지거래 중 상업·업무 행만.
    #   실거래 탭 [🏪 단지 내 상가] 보기에 쓴다. 없으면 빈 안내만 깔끔하게 보여 준다(인근 참고 거래 미표시).
    direct_trades = []
    try:
        if isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit():
            dj = _jibun_from_pnu(pnu)
            for row in _fintate_parcel_trades(pnu):
                if (row.get("propertyType") or "") != "COMMERCIAL":
                    continue
                dit = _fintate_trade_item(row, umd or "", dj)
                if dit:
                    direct_trades.append(dit)
        direct_trades.sort(key=lambda t: str(t.get("deal_ymd") or ""), reverse=True)
        direct_trades = direct_trades[:20]
    except Exception:
        direct_trades = []
    direct_trades_meta = {
        "available": bool(direct_trades),
        "total": len(direct_trades),
        "source": "핀테이트 필지거래(국토교통부 상업·업무 실거래 원본)",
        "label": "이 필지 상가 실거래 (핀테이트 필지거래 · 국토교통부 상업·업무 실거래)",
        "note": ("이 필지(단지)에서 실제로 거래된 상가 실거래입니다." if direct_trades else ""),
        "empty_note": "이 필지의 상가 실거래 내역이 없습니다.",
    }
    if not (store_list or shop_floors or listings or trades or direct_trades):
        return None
    listing_meta = {
        "available": bool(listings),
        "scope": "nearby",
        "label": "단지 인근 상가 매물 참고 (직방 · 반경 %s)" % _fmt_radius_label(APT_SHOP_LISTING_RADIUS_M),
        "source": "직방",
        "total": len(listings),
        "note": (
            "단지 안 상가 매물이 아니라 반경 %s 안의 직방 상가 매물입니다. 실제 단지 내 상가 매물은 네이버 부동산·콘마켓에서도 확인하세요." % _fmt_radius_label(APT_SHOP_LISTING_RADIUS_M)
            if listings else "반경 %s 안에 직방에 등록된 상가 매물이 없습니다." % _fmt_radius_label(APT_SHOP_LISTING_RADIUS_M)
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
        "direct_trades": direct_trades,
        "direct_trades_meta": direct_trades_meta,
        "stores_source": "소상공인시장진흥공단 상가(상권)정보",
        "floors_source": "건축물대장 층별현황",
    }


STORE_NEAR_RADIUS_M = 25.0


def _store_listing_distance(it):
    """직방 상가 매물의 대상 필지까지 거리(m) — 없으면 None."""
    try:
        v = it.get("_dist_m")
        if v is None:
            v = it.get("dist_m")
        return float(v) if v is not None else None
    except Exception:
        return None


def _store_listing_badge(dist_m):
    """[2026.12.27.10] 매물 카드 배지 — 25m 안은 '이 필지(추정)', 그 밖은 '주변 상가 · ○○m'."""
    if dist_m is None:
        return "주변 상가"
    if dist_m <= STORE_NEAR_RADIUS_M:
        return "이 필지(추정)"
    return f"주변 상가 · {int(round(dist_m))}m"


def _store_listing_rows(raw_list, limit=10):
    """[2026.12.27.10] 직방 상가 매물 → 표시용 행.

    · 25m 안(이 필지 부근 추정) 매물을 맨 위로, 그 다음은 매매 우선·가까운 순으로 정렬해 최대 limit건.
    · 카드 배지(이 필지(추정) / 주변 상가 · ○○m)까지 붙여 돌려준다.
    """
    rows = []
    for it in (raw_list or []):
        row = _map_store_listing(it)
        d = _store_listing_distance(it)
        if row.get("dist_m") is None and d is not None:
            row["dist_m"] = round(d, 1)
        dd = _store_listing_distance(row)
        row["badge"] = _store_listing_badge(dd)
        is_sale = (it.get("sales_title") == "매매" or (it.get("매매금액") or 0) > 0)
        near = 0 if (dd is not None and dd <= STORE_NEAR_RADIUS_M) else 1
        rows.append(((near, 0 if is_sale else 1, dd if dd is not None else 99999.0), row))
    rows.sort(key=lambda x: x[0])
    return [r[1] for r in rows[:limit]]


def build_listings(lat, lng, prop_kind, jkey, building, danji_items, umd, danji=None, target_pnu="", floors=None, shop_house=None):
    """직방에서 실제 등록 매물을 가져온다. 지번이 맞는 단지·주변만, 없으면 빈 목록."""
    if prop_kind == "아파트" and (danji or danji_items):
        if not danji:
            danji = _find_zigbang_danji(danji_items, lat, lng, jkey, building)
        if danji:
            data = _zigbang_danji_listings(danji["id"])
            if data:
                raw_list = data.get("list") or []
                # [2026.12.27.8] 아파트 단지 매물에도 단지 좌표를 붙여 지도 번호 핀으로 묶는다.
                items = [_map_danji_listing(it, danji["name"], did=danji["id"], lat=danji.get("lat"), lng=danji.get("lng")) for it in raw_list]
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
            "note": "직방에서 토지 매물은 지원하지 않습니다. 네이버 부동산·콘마켓에서 확인하세요.",
        }
    elif prop_kind == "상업·업무":
        radius = 700
        raw_list = _zigbang_store_listings(lat, lng, radius=radius) or []
        store_items = _store_listing_rows(raw_list, limit=10)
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
                    # [2026.12.27.10] 제목에서 동 이름 생략 — 700m 반경이면 옆 동네 매물이 섞일 수 있다
                    "label": "상가주택 임대·상가 매물 (직방 · 실시간)",
                    "source": "직방",
                    "total": len(items),
                    "radius_m": radius,
                    "hide_total": True,
                    "badges": ["원룸·빌라", "상가"],
                    "house_scope": house_meta.get("scope") or "",
                    "note": ", ".join(note_parts) + ". 조회 시점에 따라 달라집니다.",
                }
        if store_items:
            # [2026.12.27.10] 25m(좌표 거리) 기준 — 이 필지 부근 매물과 주변 상가 매물을 나눠 제목·문구를 정리.
            #   제목에 동 이름은 넣지 않는다(반경 700m 안 옆 동네 매물이 섞일 수 있음).
            near_n = sum(1 for x in store_items if x.get("dist_m") is not None and float(x.get("dist_m")) <= STORE_NEAR_RADIUS_M)
            far_n = len(store_items) - near_n
            if near_n > 0 and far_n > 0:
                label = f"이 필지 부근 · 주변 상가 매물 (직방 · 반경 {radius}m)"
                note = f"이 필지(반경 25m 추정) 매물 {near_n}건 · 주변 상가 {far_n}건"
            elif near_n > 0:
                label = f"이 필지 부근 상가 매물 (직방 · 반경 {radius}m)"
                note = f"이 필지(반경 25m 추정) 매물 {near_n}건"
            else:
                label = f"주변 상가 매물 (직방 · 반경 {radius}m)"
                note = f"이 필지 부근(25m) 매물은 없으며, 주변({radius}m) 상가 매물입니다."
            return store_items, {
                "available": True,
                "scope": "nearby",
                "label": label,
                "source": "직방",
                "total": len(raw_list),
                "shown": len(store_items),
                "radius_m": radius,
                "hide_total": True,
                "near_m": int(STORE_NEAR_RADIUS_M),
                "note": note,
            }
    return [], _no_listing_meta(prop_kind)


def get_bcode_for_address(addr: str):
    # Extract 시군구 + 동/읍/면 (e.g., "양산시 평산동", "동래구 사직동")
    # [2026.12.28.2] '일산동구'를 '일산동'으로 잘라 검색하거나 '성수동2가'를 '성수동'으로 뭉개지 않게
    #   동·읍·면 토큰은 뒤에 한글이 붙지 않는 것만 취하고 'N가'를 포함한다.
    m = re.search(r"([가-힣]+(?:시|군|구))\s+([가-힣0-9]+?(?:동|읍|면)(?:\d{1,2}가)?)(?![가-힣])", addr or "")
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


def fetch_eum_land(resolved_addr: str, query: str, bcode_hint: str = "", stats=None):
    # [2026.12.29.10] 리(里) 단위 주소는 지역 검색이 면(面) 법정동코드(예: 둔포면 4420036000)를 돌려줘
    #   엉뚱한 PNU로 토지이음을 조회하게 된다 → 좌표·지번으로 확인한 필지 PNU의 법정동코드(bcode_hint)를 우선한다.
    hint_bc = bcode_hint if (isinstance(bcode_hint, str) and len(bcode_hint) == 10 and bcode_hint.isdigit()) else ""
    bcode = hint_bc or get_bcode_for_address(resolved_addr) or get_bcode_for_address(query) or ""
    if not bcode:
        return None
    jkey = extract_jibun(query) or extract_jibun(resolved_addr)
    if not jkey:
        return None
    parts = jkey.split("-")
    bun = parts[0].zfill(4)
    ji = (parts[1] if len(parts) > 1 else "0").zfill(4)
    land_gbn = "2" if re.search(r"(?:동|읍|면|리)" + _DONG_GA + r"\s*산", query + " " + (resolved_addr or "")) else "1"
    pnu = f"{bcode}{land_gbn}{bun}{ji}"
    # [2026.12.31.5] .51 — 11번: 토지이음(eum) 30일 장기 캐시 — 완전 응답(지목·면적·용도지역·공시지가 모두 있고 핀테이트 폴백 아님)만 저장한다
    _eum_stat = stats if isinstance(stats, dict) else None
    if _eum_stat is not None and "eum_cache_hit" not in _eum_stat:
        _eum_stat["eum_cache_hit"] = False
    _eum_c = _lc_get("eum", pnu)
    if isinstance(_eum_c, dict) and _eum_c.get("jimok") and _eum_c.get("area") and _eum_c.get("zone") and _eum_c.get("official_won"):
        if _eum_stat is not None:
            _eum_stat["eum_cache_hit"] = True
        return _eum_c
    _price_c = _lc_get("price", pnu)
    _price_rows_cached = None
    if isinstance(_price_c, dict) and isinstance(_price_c.get("rows"), list) and _price_c.get("rows"):
        _price_rows_cached = _price_c["rows"]
        if _eum_stat is not None:
            _eum_stat["price_cache_hit"] = True
    _jiga_pool = None
    _jiga_fut = None
    try:
        # [2026.12.30.4] .39 — 개별공시지가 연도별(luLandDetYearAjax)은 PNU 만 있으면 되므로
        #   토지이음 메인 페이지(순차 1차 요청)와 병렬로 먼저 출발시킨다(순차 대기 약 0.4~1초 절약).
        # [2026.12.31.5] .51 — 공시지가 30일 장기 캐시에 있으면 외부 호출을 하지 않는다.
        if _price_rows_cached is None:
            try:
                _jiga_pool = ThreadPoolExecutor(max_workers=1)
                _jiga_fut = _jiga_pool.submit(
                    requests.get,
                    "https://www.eum.go.kr/web/ar/lu/luLandDetYearAjax.jsp",
                    params={"pnu": pnu},
                    headers={"User-Agent": "Mozilla/5.0", "Referer": "https://www.eum.go.kr/web/ar/lu/luLandDet.jsp"},
                    timeout=6,
                )
            except Exception:
                _jiga_fut = None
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
        if _price_rows_cached is not None:
            jiga_rows = [dict(x) for x in _price_rows_cached if isinstance(x, dict)]
        else:
            try:
                rj = _jiga_fut.result(timeout=2.5) if _jiga_fut is not None else requests.get(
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
            if jiga_rows:
                # [2026.12.31.5] .51 — 공시지가 30일 장기 캐시 저장(응답 성공·행 있을 때만)
                _lc_put("price", pnu, {"rows": jiga_rows})
        try:
            if _jiga_pool is not None:
                _jiga_pool.shutdown(wait=False)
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
        fb_ym = None
        # [2026.12.31.18] .64 — 공시지가가 핀테이트 폴백값인지 따로 표시한다(추정시세 보류 가드용).
        official_won_fallback = False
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
                official_won_fallback = True
                fb_ym = fb.get("official_ym") or ""
            if fb.get("road_side"):
                road_side_out = fb["road_side"]
            if used_fb:
                fallback_note = FINTATE_LAND_FALLBACK_NOTE

        out = {
            "pnu": pnu,
            "loc": loc_out,
            "jimok": jimok_out,
            "area": area_val,
            "zone": zone_out,
            "road_side": road_side_out,
            "official_won": cur_won,
            "official_ym": jiga_rows[-1]["ym"] if jiga_rows else (fb_ym or None),
            "official_won_fallback": bool(official_won_fallback),
            "trend": trend_man if len(trend_man) >= 2 else None,
            "trend_labels": trend_labels if len(trend_labels) >= 2 else None,
            "fallback_note": fallback_note,
            "eum_url": f"https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?mode=search&selSido={pnu[:2]}&selSgg={pnu[2:5]}&selUmd={pnu[5:8]}&selRi={pnu[8:10]}&landGbn={pnu[10]}&bobn={pnu[11:15]}&bubn={pnu[15:19]}&pnu={pnu}",
        }
        # [2026.12.31.5] .51 — 토지이음 30일 장기 캐시 저장: 완전 응답(지목·면적·용도지역·공시지가 있고 폴백 아님)만
        if (out.get("jimok") and out.get("area") and out.get("zone") and out.get("official_won")
                and not out.get("fallback_note") and isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
            _lc_put("eum", pnu, out)
        return out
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


def _land_act_data(pnu):
    """[2026.12.28.4] 행위제한 응답 본문 — /api/land_act 와 /api/parcel_tab?tab=act 가 함께 쓴다.
    [2026.12.31.6] .52 7번 — 휘발성 SQLite(land_act_cache)에만 있던 결과를 30일 장기 캐시
      (parcel_long_cache · Supabase → app_settings 폴백 · 로컬 SQLite, _lc_get/_lc_put "act")에 편입.
      재배포·재기동으로 SQLite가 비어도 30일 동안은 외부(토지이음) 호출 없이 바로 응답한다.
      · 법제처 조례 매칭이 미완료(ordinance_meta_pending)인 응답은 장기 캐시에 넣지 않는다(15분 SQLite만).
    → (dict, status) 형태로 돌려준다."""
    now = time.time()
    # [2026.12.31.18] .64 — refresh=1(↻)은 행위제한 30일 캐시도 재사용한다(진짜 강제 재조회만 우회).
    force = _is_cache_bypass()

    def _lc_usable(d):
        return (isinstance(d, dict) and d.get("ok") and isinstance(d.get("items"), list) and len(d.get("items")) > 0
                and ("ordinances" in d) and not d.get("ordinance_meta_pending"))

    # 1) 30일 장기 캐시(영구) — 재기동돼도 유지
    if not force:
        try:
            lc = _lc_get("act", pnu)
        except Exception:
            lc = None
        if _lc_usable(lc):
            return lc, 200
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT payload, ts FROM land_act_cache WHERE pnu = ?", (pnu,)
        ).fetchone()
        if row and (now - (row[1] or 0)) < LAND_ACT_TTL_SEC and not force:
            cached = json.loads(row[0])
            # 조례 추출 이전 버전 캐시는 새로 조회한다
            if "ordinances" in cached:
                if _lc_usable(cached):
                    try:
                        _lc_put("act", pnu, cached)
                    except Exception:
                        pass
                return cached, 200
        try:
            data = fetch_land_act(pnu)
        except Exception as exc:
            if row:
                cached = json.loads(row[0])
                cached["stale"] = True
                return cached, 200
            is_outage = "EUM_TEMP_OUTAGE" in str(exc)
            return {
                "ok": False,
                "pnu": pnu,
                "error_code": "EUM_TEMP_OUTAGE" if is_outage else "LAND_ACT_ERROR",
                "error": (
                    "토지이음 일시 장애(코드:-1)로 행위제한 상세표를 불러올 수 없어요. 아래 법제처 용도지역 조례 원문으로 확인해 주세요."
                    if is_outage
                    else "토지이음 행위제한을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
                ),
            }, 200
        if not data.get("items"):
            if row:
                return json.loads(row[0]), 200
            return {
                "ok": False,
                "pnu": pnu,
                "error": "토지이음에서 행위제한 정보를 찾지 못했습니다.",
            }, 200
        # 법제처 매칭이 미완료면 15분만 캐시해 다음 조회에서 다시 시도한다
        ttl = LAND_ACT_PARTIAL_TTL_SEC if data.get("ordinance_meta_pending") else LAND_ACT_TTL_SEC
        cache_ts = now - (LAND_ACT_TTL_SEC - ttl)
        conn.execute(
            "INSERT OR REPLACE INTO land_act_cache (pnu, payload, ts) VALUES (?, ?, ?)",
            (pnu, json.dumps(data, ensure_ascii=False), cache_ts),
        )
        conn.commit()
        if _lc_usable(data):
            try:
                _lc_put("act", pnu, data)
            except Exception:
                pass
        return data, 200
    finally:
        conn.close()


@app.get("/api/land_act")
def land_act():
    pnu = re.sub(r"\D", "", request.args.get("pnu") or "")
    if len(pnu) != 19:
        return jsonify(ok=False, error="PNU(19자리)가 필요합니다."), 400
    body, status = _land_act_data(pnu)
    return jsonify(body), status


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
    · [2027.01.01.17] .83 2번 — 공장/창고 대안은 이 rent_yield(직방 상가 호가)를 쓰지 않는다(사업성 분석 공장/창고 단독 모드에서 참고 추정치로 계산).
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
    # [2027.01.02.11] .98 1번 — 상가 임대료는 건물 탭과 같은 단일 함수 compute_floor_rent(직방 700m 상가 호가
    # 층별 분리 중앙값 · 연식 가중치 없음)를 그대로 재사용한다. 주거지역의 상가주택(상가 층)도 같은 행을 쓴다.
    floor_rent = None
    fr = None
    apply_floor_unit = False
    try:
        fr = compute_floor_rent(lat, lng, "상업·업무", floors=None, building=None)
    except Exception:
        fr = None
    fr_rows_ok = []
    if fr and fr.get("available"):
        fr_rows = fr.get("rows") or []
        floor_rent = {
            "available": True,
            "mode": fr.get("mode") or "",
            "source": fr.get("source") or "직방 상가·점포 임대 호가",
            "basisTime": fr.get("basisTime") or "",
            "radius": fr.get("radius") or 700,
            "sampleN": int(fr.get("sampleN") or 0),
            "rows": fr_rows,
        }
        fr_rows_ok = [r for r in fr_rows if r and int(r.get("sampleN") or 0) > 0 and float(r.get("rentPerPyeong") or 0) > 0]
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
        if (n <= 0 or unit_rent_man_py is None) and fr_rows_ok:
            market = "상가(직방 임대 호가)"
            apply_floor_unit = True
    else:
        market = "상가(직방 임대 호가)"
        apply_floor_unit = True
    if apply_floor_unit and fr_rows_ok:
        tw = sum(int(r.get("sampleN") or 0) for r in fr_rows_ok) or 1
        unit_rent_man_py = round(sum(float(r.get("rentPerPyeong") or 0) * int(r.get("sampleN") or 0) for r in fr_rows_ok) / tw, 1)
        unit_dep_man_py = round(sum(float(r.get("depositPerPyeong") or 0) * int(r.get("sampleN") or 0) for r in fr_rows_ok) / tw, 1)
        n = int((fr or {}).get("sampleN") or tw)
        basis = f"직방 인근 상가 임대 호가 반경 {(fr or {}).get('radius') or 700}m · 층별 분리 중앙값(1층·2층·3층 이상·지하) · {n}건"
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
        # [2027.01.02.11] .98 1번 — 층별 분리 중앙값 원본 행(compute_floor_rent 그대로) — 신축 사업성 분석의 층별 상가 임대료 단일 출처
        "floor_rent": floor_rent,
        "gfa_pyeong": round(gfa_py, 1),
        "est_monthly_man": monthly_man,
        "est_annual_man": annual_man,
        "cost_mid_man": cost_mid,
        "yield_pct": (round(annual_man * 100.0 / cost_mid, 2) if cost_mid > 0 else None),
        "note": (
            "신축 최대 연면적 × 주변 월세 중앙값으로 계산한 참고치입니다. "
            "상가 임대료는 건물 탭과 같은 직방 상가 호가의 층별 분리 중앙값(연식 가중치 없음)을 층별 면적에 적용합니다. "
            "수익률은 예상 건축비(범위 중간값) 대비 단순 임대수익률이며 토지비·공실·관리비·대출이자·세금은 반영하지 않았습니다."
        ),
    }
    return out


@app.get("/api/land_plan_detail")
def land_plan_detail():
    """토지 탭 「토지이용계획」 상세: 지역·지구등 전체 + 조례 건폐율·용적률 상한 + 신축 가능 규모·예상 건축비.
    [2026.12.28.4] refresh=1 이면 이번 요청만 캐시를 우회해 다시 조회한다(↻ 새로고침)."""
    refresh = _arg_truthy(request.args.get("refresh"))
    # [2026.12.31.18] .64 — 토지이용계획 상세는 refresh=1 이면 토지이음·조례를 실제로 다시 받아야 하므로 사실 자료 캐시까지 우회한다.
    token = _CACHE_BYPASS.set(True) if refresh else None
    try:
        return _land_plan_detail_impl()
    finally:
        if token is not None:
            _CACHE_BYPASS.reset(token)


def _land_plan_detail_impl():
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


# ── [2026.12.29.2] 무료 3D 신축 매스 뷰어 — 주변 건물 윤곽·높이 컨텍스트 ──────────────
#   · 대상 필지 경계: VWorld 연속지적도 LP_PA_CBND_BUBUN
#   · 주변 건물: VWorld GIS건물통합정보 LT_C_BLDGINFO(높이·층수·용도) → 없으면 LT_C_SPBD(윤곽·층수)
#   · 반경 80m(BOX 조회 후 중심점 거리로 필터), 120동 제한, 7일 캐시, 6초 타임아웃
#   · VWORLD_API_KEY 없음/타임아웃/응답 없음 → 지어낸 이름·주소 없이 '개략 주변 매스'(approximate=True) 폴백
PARCEL_3D_TTL_SEC = 7 * 24 * 3600
PARCEL_3D_APPROX_TTL_SEC = 3600
PARCEL_3D_RADIUS_M = 80
PARCEL_3D_MAX_BUILDINGS = 120
PARCEL_3D_MAX_ROADS = 60
PARCEL_3D_ROAD_PAD_M = 20
PARCEL_3D_ROAD_DEFAULT_WIDTH_M = 7.0
_P3D_ROAD_JIMOK = "도"
PARCEL_3D_CACHE_VERSION = "v5"  # [2027.01.02.2] .89 8번 — 대상 필지 건물 포함 판정 강화(L자·별동 B동) · 면적·정리된 링 포함으로 버전업
PARCEL_3D_MAX_ROAD_LINES = 40
PARCEL_3D_ROAD_MIN_LINE_M = 6.0


def _p3d_centroid(ring):
    """[[lat,lng],...] 링의 단순 중심(경계상자 중앙)."""
    if not isinstance(ring, list) or not ring:
        return None
    lats = [float(p[0]) for p in ring if isinstance(p, (list, tuple)) and len(p) >= 2]
    lngs = [float(p[1]) for p in ring if isinstance(p, (list, tuple)) and len(p) >= 2]
    if not lats or not lngs:
        return None
    return ((min(lats) + max(lats)) / 2.0, (min(lngs) + max(lngs)) / 2.0)


def _p3d_ring_clean(ring):
    """[2027.01.02.2] .89 8번 — 닫힘점·연속 중복점이 남은 링을 정리(3D 삼각분할 아티팩트 예방)."""
    if not isinstance(ring, list) or not ring:
        return []
    out = []
    for p in ring:
        if not (isinstance(p, (list, tuple)) and len(p) >= 2):
            continue
        try:
            pt = (float(p[0]), float(p[1]))
        except Exception:
            continue
        if out and abs(out[-1][0] - pt[0]) < 1e-9 and abs(out[-1][1] - pt[1]) < 1e-9:
            continue
        out.append(pt)
    if len(out) >= 2 and abs(out[0][0] - out[-1][0]) < 1e-9 and abs(out[0][1] - out[-1][1]) < 1e-9:
        out.pop()
    return out


def _p3d_poly_centroid(ring):
    """[2027.01.02.2] .89 8번 — 면적 가중 실제 폴리곤 중심(L자처럼 휘어진 건물도 건물 안쪽 점을 얻는다)."""
    pts = _p3d_ring_clean(ring)
    if len(pts) < 3:
        return _p3d_centroid(ring)
    try:
        a = c_lat = c_lng = 0.0
        n = len(pts)
        for i in range(n):
            y0, x0 = pts[i]
            y1, x1 = pts[(i + 1) % n]
            cr = x0 * y1 - x1 * y0
            a += cr
            c_lng += (x0 + x1) * cr
            c_lat += (y0 + y1) * cr
        if abs(a) < 1e-18:
            return _p3d_centroid(ring)
        return (c_lat / (3.0 * a), c_lng / (3.0 * a))
    except Exception:
        return _p3d_centroid(ring)


def _p3d_ring_area_m2(ring):
    """링의 대략 면적(㎡) — 위경도 shoelace에 위도 보정."""
    pts = _p3d_ring_clean(ring)
    if len(pts) < 3:
        return 0.0
    try:
        mlat = sum(p[0] for p in pts) / len(pts)
        ky = 111320.0
        kx = 111320.0 * max(0.2, math.cos(math.radians(mlat)))
        s = 0.0
        n = len(pts)
        for i in range(n):
            y0, x0 = pts[i]
            y1, x1 = pts[(i + 1) % n]
            s += (x0 * kx) * (y1 * ky) - (x1 * kx) * (y0 * ky)
        return abs(s) / 2.0
    except Exception:
        return 0.0


def _p3d_building_in_target(polys, target_polys):
    """[2027.01.02.2] .89 공통 8번 — 건물 폴리곤이 대상 필지(링) 안에 있는지 판정.

    기존에는 첫 다각형의 경계상자 중앙 한 점만 보았는데, L자처럼 휘어진 건물이나
    필지 경계에 걸쳐 선 별동(B동)이 빠질 수 있었다. 이제 폴리곤 중심(면적 가중)·꼭지점·변 중점
    샘플이 대상 필지 안쪽인지로 판정한다(주변 필지 건물과 겹쳐 오분류되지 않도록 내부 점만 본다)."""
    if not target_polys:
        return False
    for poly in (polys or []):
        if not poly:
            continue
        ring = _p3d_ring_clean(poly[0] if isinstance(poly, (list, tuple)) else poly)
        if len(ring) < 3:
            continue
        c = _p3d_poly_centroid(ring)
        samples = []
        if c:
            samples.append(c)
        step = max(1, len(ring) // 12)
        samples.extend(ring[::step])
        n = len(ring)
        for i in range(0, n, max(1, n // 8)):
            q0, q1 = ring[i], ring[(i + 1) % n]
            samples.append(((q0[0] + q1[0]) / 2.0, (q0[1] + q1[1]) / 2.0))
        for tp in target_polys:
            tr = _p3d_ring_clean(tp[0] if isinstance(tp, (list, tuple)) else tp)
            if len(tr) < 3:
                continue
            # 대상 필지의 구멍(안뜰)은 제외 — 외곽 링 안이고 구멍 밖이면 대상 안
            holes = [h for h in (tp[1:] if isinstance(tp, (list, tuple)) else []) if isinstance(h, list) and len(h) >= 3]
            inside_n = 0
            for si, sp in enumerate(samples):
                if not _p3d_point_in_ring(sp[0], sp[1], tr):
                    continue
                in_hole = False
                for h in holes:
                    if _p3d_point_in_ring(sp[0], sp[1], h):
                        in_hole = True
                        break
                if in_hole:
                    continue
                if si == 0:   # 면적 가중 중심이 대상 안이면 바로 대상 건물
                    return True
                inside_n += 1
            # 경계에 걸친 인접 건물을 잘못 넣지 않도록 내부 샘플이 3개 이상일 때만 대상으로 본다
            if inside_n >= 3:
                return True
    return False


def _p3d_dist_m(lat1, lng1, lat2, lng2):
    try:
        r = 6371000.0
        p1, p2 = math.radians(float(lat1)), math.radians(float(lat2))
        dp = p2 - p1
        dl = math.radians(float(lng2) - float(lng1))
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * r * math.asin(min(1.0, math.sqrt(a)))
    except Exception:
        return None


def _p3d_point_in_ring(lat, lng, ring):
    """[[lat,lng],...] 링 안쪽 여부(ray casting)."""
    if not isinstance(ring, list) or len(ring) < 3:
        return False
    inside = False
    try:
        n = len(ring)
        j = n - 1
        for i in range(n):
            yi, xi = float(ring[i][0]), float(ring[i][1])
            yj, xj = float(ring[j][0]), float(ring[j][1])
            if ((xi > lng) != (xj > lng)) and (lat < (yj - yi) * (lng - xi) / ((xj - xi) or 1e-15) + yi):
                inside = not inside
            j = i
    except Exception:
        return False
    return inside


def _p3d_num(v, default=None):
    try:
        if v is None:
            return default
        s = str(v).strip().replace(",", "")
        if not s:
            return default
        n = float(s)
        return n if math.isfinite(n) else default
    except Exception:
        return default


def _p3d_building_metrics(props):
    """VWorld 건물 속성에서 (높이 m, 높이 출처, 지상층수, 지하층수, 이름, 주용도)를 방어적으로 읽는다."""
    props = props if isinstance(props, dict) else {}
    h = None
    for k in ("height", "hg", "strc_hg", "bld_hg", "건물높이", "ht"):
        h = _p3d_num(props.get(k))
        if h is not None and 0 < h <= 400:
            break
        h = None
    floors = None
    for k in ("grnd_flr", "gro_flo_co", "grnd_flr_co", "grnd_flr_ct", "flr_co", "ground_flr"):
        n = _p3d_num(props.get(k))
        if n is not None and 0 < n <= 200:
            floors = int(n)
            break
    ugr = None
    for k in ("ugrnd_flr", "under_flr", "ugrnd_flr_co", "basement_flr"):
        n = _p3d_num(props.get(k))
        if n is not None and 0 <= n <= 20:
            ugr = int(n)
            break
    name = ""
    for k in ("buld_nm", "bld_nm", "name", "건물명", "건물이름"):
        v = props.get(k)
        if v is not None and str(v).strip():
            name = str(v).strip()[:120]
            break
    purps = ""
    for k in ("main_purps", "purps", "main_purps_nm", "use_nm", "용도"):
        v = props.get(k)
        if v is not None and str(v).strip():
            purps = str(v).strip()[:80]
            break
    if h is not None:
        return h, "height", floors, ugr, name, purps
    if floors is not None:
        return round(floors * 3.3, 1), "floors", floors, ugr, name, purps
    return 12.0, "default", floors or 3, ugr, name, purps


VWORLD_BUILDING_SOURCE = "VWorld 건물통합정보(건축물대장 미조회 폴백)"
VWORLD_BUILDING_NOTE = (
    "건축물대장(총괄표제부·표제부)에서 건물을 확인하지 못해 VWorld 건물통합정보의 실제 건물 위치·높이로 "
    "건물 존재를 확인했습니다. 나대지가 아니므로 토지(나대지)로 분류하지 않고, 대장 면적은 없어 신뢰 높음은 제한됩니다."
)
_PUBLIC_SPECIAL_RE = re.compile(
    r"시청|도청|구청|군청|주민센터|주민자치|읍사무소|면사무소|의회|경찰서|지구대|소방서|119|세무서|법원|검찰|우체국|정부|청사|"
    r"국립|공공|문화회관|예술회관|체육관|종합운동장|도서관|박물관|미술관|대학교|대학병원|병원|학교|교육청|한국전력|한전|"
    r"수자원|코레일|KT|LGU|통신|가스공사|개발공사|주공|LH|공사|공단|복합건물|복합시설|터미널|백화점|대형마트"
)

def _is_public_special_text(*parts):
    txt = " ".join(str(p or "") for p in parts)
    return bool(_PUBLIC_SPECIAL_RE.search(txt))


def _point_in_poly(lat, lng, poly):
    """poly: [[lat, lng], ...] — 점이 다각형 안인지(레이 캐스팅)."""
    inside = False
    n = len(poly or [])
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        yi, xi = poly[i][0], poly[i][1]
        yj, xj = poly[j][0], poly[j][1]
        if ((yi > lat) != (yj > lat)) and (lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def _vworld_building_fallback(lat, lng, host_url="", query="", resolved_addr="", radius=25.0):
    """[2026.12.31.6] .52 5번 — 건축물대장이 비어 있을 때 VWorld 건물통합정보로 건물 존재를 확인한다.
    LT_C_BLDGINFO(건물 점+속성) → LT_C_SPBD(건물 폴리콘) 순으로 조회해 대상 좌표를 포함하거나
    가장 가까운(반경 25m) 건물의 높이·층수·이름·용도를 돌려준다. 없으면 None."""
    try:
        lat_f, lng_f = float(lat), float(lng)
    except Exception:
        return None
    if not (-90 <= lat_f <= 90 and -180 <= lng_f <= 180):
        return None
    if not (os.environ.get("VWORLD_API_KEY") or "").strip():
        return None
    d_lat = radius / 111320.0
    d_lng = radius / (111320.0 * max(0.2, math.cos(math.radians(lat_f))))
    box = f"BOX({lng_f - d_lng:.6f},{lat_f - d_lat:.6f},{lng_f + d_lng:.6f},{lat_f + d_lat:.6f})"
    best = None

    def _dist_m(la, lo):
        return _haversine_m(lat_f, lng_f, la, lo) if "_haversine_m" in globals() else math.hypot((la - lat_f) * 111320, (lo - lng_f) * 111320 * math.cos(math.radians(lat_f)))

    feats, _st = _p3d_vworld_features("LT_C_BLDGINFO", box, size=60, timeout=4.0, host_url=host_url)
    for feat in (feats or []):
        if not isinstance(feat, dict):
            continue
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        if geom.get("type") != "Point" or len(coords) < 2:
            continue
        try:
            lo, la = float(coords[0]), float(coords[1])
        except Exception:
            continue
        d = _dist_m(la, lo)
        if d > radius:
            continue
        props = feat.get("properties") or {}
        h, hsrc, fl, ug, nm, purps = _p3d_building_metrics(props)
        score = d - (0 if (nm or purps) else 0)
        if best is None or score < best[0]:
            best = (score, {"dist": d, "lat": la, "lng": lo, "height_m": h, "height_src": hsrc,
                            "grnd_flr": fl or 0, "ugrnd_flr": ug or 0, "bld_nm": nm, "main_purps": purps, "layer": "LT_C_BLDGINFO"})
    if best is None:
        feats2, _st2 = _p3d_vworld_features("LT_C_SPBD", box, size=80, timeout=4.0, host_url=host_url)
        for feat in (feats2 or []):
            if not isinstance(feat, dict):
                continue
            polys = _geojson_polygons_to_latlng(feat.get("geometry"))
            if not polys:
                continue
            ring = max(polys, key=lambda p: len(p) if p else 0)
            if not ring:
                continue
            inside = _point_in_poly(lat_f, lng_f, ring)
            cen = _p3d_centroid(ring) if "_p3d_centroid" in globals() else (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
            d = _dist_m(cen[0], cen[1])
            if not inside and d > radius:
                continue
            props = feat.get("properties") or {}
            h, hsrc, fl, ug, nm, purps = _p3d_building_metrics(props)
            score = (0 if inside else 1000 + d)
            if best is None or score < best[0]:
                best = (score, {"dist": d, "lat": cen[0], "lng": cen[1], "height_m": h, "height_src": hsrc,
                                "grnd_flr": fl or 0, "ugrnd_flr": ug or 0, "bld_nm": nm, "main_purps": purps, "layer": "LT_C_SPBD"})
    if best is None:
        return None
    v = best[1]
    nm = str(v.get("bld_nm") or "").strip()
    purps = str(v.get("main_purps") or "").strip()
    public_like = _is_public_special_text(nm, purps, query, resolved_addr)
    if not purps:
        purps = "공공업무시설" if public_like else "업무시설"
    if not nm and public_like:
        nm = (query or resolved_addr or "").strip()
    grnd = int(v.get("grnd_flr") or 0)
    ug = int(v.get("ugrnd_flr") or 0)
    return {
        "plat_plc": resolved_addr or query or "", "new_plat_plc": "",
        "jibun_key": extract_jibun(resolved_addr or query or ""),
        "bld_nm": nm[:120], "main_purps": purps, "etc_purps": "", "strct": "",
        "plat_area": 0.0, "arch_area": 0.0, "tot_area": 0.0,
        "bc_rat": 0.0, "vl_rat": 0.0,
        "grnd_flr": grnd, "ugrnd_flr": ug, "height_m": v.get("height_m"),
        "hhld_cnt": 0, "parking_cnt": 0, "approval_year": None, "use_apr_day": "",
        "floor_uses": [purps] if purps else [],
        "source": VWORLD_BUILDING_SOURCE,
        "has_vworld_building": True,
        "vworld_layer": v.get("layer"), "vworld_dist_m": round(v.get("dist") or 0, 1),
        "is_public_special": bool(public_like),
    }


def _attach_vworld_building_if_vacant(building, lat, lng, host_url, query="", resolved_addr=""):
    """대장 건물이 없거나 비어 나대지로 보일 때만 VWorld 건물통합정보로 한 번 더 확인한다.
    반환: (building, attached_bool). 기존 대장 건물에 VWorld 확인만 덧붙일 때도 attached=True."""
    if building and not _is_vacant_land_building(building):
        return building, False
    vb = None
    try:
        vb = _vworld_building_fallback(lat, lng, host_url, query, resolved_addr)
    except Exception:
        vb = None
    if not vb:
        return building, False
    if building:
        merged = dict(building)
        for k in ("bld_nm", "main_purps", "grnd_flr", "ugrnd_flr", "height_m", "vworld_layer", "vworld_dist_m", "is_public_special"):
            if not merged.get(k) and vb.get(k):
                merged[k] = vb[k]
        merged["has_vworld_building"] = True
        merged["source"] = (building.get("source") or "") + " + " + VWORLD_BUILDING_SOURCE
        return merged, True
    return vb, True


def _p3d_vworld_features(layer, geom_filter, size=400, timeout=6.0, host_url=""):
    key = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if not key:
        return [], "no_key"
    domain = _vworld_domain(host_url)
    params = {
        "service": "data", "version": "2.0", "request": "GetFeature", "data": layer,
        "key": key, "domain": domain, "geomFilter": geom_filter,
        "crs": "EPSG:4326", "format": "json", "geometry": "true", "attribute": "true",
        "size": str(size), "page": "1",
    }
    try:
        r = requests.get(
            "https://api.vworld.kr/req/data", params=params,
            headers={"Referer": domain + "/", "User-Agent": "Mozilla/5.0"},
            timeout=timeout,
        )
        if r.status_code != 200:
            return [], f"http_{r.status_code}"
        d = r.json()
    except Exception:
        return [], "timeout"
    resp = d.get("response") if isinstance(d, dict) else None
    if not isinstance(resp, dict):
        return [], "bad_response"
    if resp.get("status") == "NOT_FOUND":
        return [], "not_found"
    if resp.get("status") != "OK":
        return [], "vworld_error"
    try:
        feats = (((resp.get("result") or {}).get("featureCollection") or {}).get("features")) or []
        return (feats if isinstance(feats, list) else []), "ok"
    except Exception:
        return [], "parse_error"


def _p3d_is_road_jibun(jibun):
    """연속지적도 jibun(예: '808 대', '98-3 도')의 지목이 도로('도')인지."""
    s = str(jibun or "").strip().replace("\t", " ")
    if not s:
        return False
    parts = s.split()
    if len(parts) < 2:
        return False
    return parts[-1] == _P3D_ROAD_JIMOK


def _p3d_geojson_lines(geometry):
    """GeoJSON LineString/MultiLineString → [[[lat, lng], ...], ...]."""
    lines = []
    if not isinstance(geometry, dict):
        return lines
    gtype = geometry.get("type")
    coords = geometry.get("coordinates")
    if not isinstance(coords, list):
        return lines
    if gtype == "LineString":
        raw_lines = [coords]
    elif gtype == "MultiLineString":
        raw_lines = [c for c in coords if isinstance(c, list)]
    else:
        return lines
    for raw in raw_lines:
        out = []
        for pt in raw:
            if not isinstance(pt, (list, tuple)) or len(pt) < 2:
                continue
            try:
                lng, lat = float(pt[0]), float(pt[1])
            except Exception:
                continue
            if math.isfinite(lat) and math.isfinite(lng):
                out.append([lat, lng])
        if len(out) >= 2:
            lines.append(out)
    return lines


def _p3d_road_name(props):
    props = props if isinstance(props, dict) else {}
    for k in ("rn", "road_nm", "road_name", "rd_nm", "name", "도로명"):
        v = props.get(k)
        if v is not None and str(v).strip():
            return str(v).strip()[:60]
    return ""


def _p3d_road_width_from_name(name):
    """[2026.12.29.4] 도로명 접미사로 현실 폭 근사 — 대로 20m · 로 10~12m · 길 6m."""
    nm = str(name or "").strip()
    if not nm:
        return None
    if "대로" in nm:
        return 20.0
    if nm.endswith("로") or "로" in nm[-3:]:
        return 11.0
    if nm.endswith("길") or "길" in nm[-3:]:
        return 6.0
    return None


def _p3d_road_width_m(props, name=""):
    props = props if isinstance(props, dict) else {}
    for k in ("width_m", "width", "road_width", "rw", "wid"):
        n = _p3d_num(props.get(k))
        if n is not None and 1.5 <= n <= 40:
            return round(n, 1)
    by_name = _p3d_road_width_from_name(name)
    if by_name is not None:
        return by_name
    return PARCEL_3D_ROAD_DEFAULT_WIDTH_M


def _p3d_round_ring(ring):
    return [[round(float(p[0]), 6), round(float(p[1]), 6)] for p in ring if isinstance(p, (list, tuple)) and len(p) >= 2]


def _p3d_line_midpoint(path):
    """폴리라인 길이 기준 중간점 — 도로명(rn) 매칭·거리 정렬에 쓴다."""
    try:
        if not path:
            return None
        if len(path) == 1:
            return path[0]
        segs, total = [], 0.0
        for i in range(len(path) - 1):
            d = _p3d_dist_m(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]) or 0.0
            segs.append(d)
            total += d
        if total <= 0:
            return path[len(path) // 2]
        half, acc = total / 2.0, 0.0
        for i, d in enumerate(segs):
            if d > 0 and acc + d >= half:
                t = (half - acc) / d
                return [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]
            acc += d
        return path[-1]
    except Exception:
        return path[len(path) // 2] if path else None


def _p3d_path_len_m(path):
    try:
        tot = 0.0
        for i in range(len(path) - 1):
            tot += _p3d_dist_m(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]) or 0.0
        return tot
    except Exception:
        return 0.0


def _p3d_filter_road_lines(lines, max_n=PARCEL_3D_MAX_ROAD_LINES):
    """[2026.12.29.4] LT_L_SPRD 중심선 정리 — 짧은 파편·중복 제거 후 가까운 순 최대 N개."""
    out = []
    seen = set()
    for ln in sorted(lines or [], key=lambda x: x.get("dist") or 0.0):
        path = ln.get("path") or []
        if len(path) < 2:
            continue
        if _p3d_path_len_m(path) < PARCEL_3D_ROAD_MIN_LINE_M:
            continue
        a, b = path[0], path[-1]
        sig = (str(ln.get("name") or ""), round(a[0], 5), round(a[1], 5), round(b[0], 5), round(b[1], 5))
        sig2 = (str(ln.get("name") or ""), round(b[0], 5), round(b[1], 5), round(a[0], 5), round(a[1], 5))
        if sig in seen or sig2 in seen:
            continue
        seen.add(sig)
        out.append(ln)
        if len(out) >= max_n:
            break
    return out


def _p3d_roads(clat, clng, radius, host_url=""):
    """[2026.12.29.4] 3D 바닥에 깔 실제 도로 — (roads, roads_source, road_lines).
    1) 연속지적도 LP_PA_CBND_BUBUN 중 지목 '도' 필지 → 실제 도로 폭 그대로의 폴리곤(roads)
    2) 도로명주소 도로 LT_L_SPRD 중심선 → road_lines 별도 제공(중앙 점선·도로명 라벨용)
       도로 폴리곤이 없으면 이 중심선으로 width_m 리본(kind=line)도 함께 만든다(하위 호환).
    도로명(rn)은 LT_L_SPRD 중심선으로 보강한다(병행 조회 · 실패해도 도로 도형은 유지).
    """
    key = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if not key:
        return [], "", []
    r_box = float(radius) + float(PARCEL_3D_ROAD_PAD_M)
    d_lat = r_box / 111320.0
    d_lng = r_box / (111320.0 * max(0.2, math.cos(math.radians(float(clat)))))
    box = f"BOX({clng - d_lng:.6f},{clat - d_lat:.6f},{clng + d_lng:.6f},{clat + d_lat:.6f})"
    roads = []
    source = ""

    # 도로명주소 도로(중심선) — 이름·폭. 실패해도 도로 표시에는 영향 없음.
    line_feats, _st_line = _p3d_vworld_features("LT_L_SPRD", box, size=60, timeout=5.0, host_url=host_url)
    lines = []
    for idx, feat in enumerate(line_feats or []):
        if not isinstance(feat, dict):
            continue
        props = feat.get("properties") if isinstance(feat.get("properties"), dict) else {}
        nm = _p3d_road_name(props)
        for path in _p3d_geojson_lines(feat.get("geometry")):
            mid = _p3d_line_midpoint(path) or path[len(path) // 2]
            dist = _p3d_dist_m(clat, clng, mid[0], mid[1])
            lines.append({
                "id": str(feat.get("id") or f"road-line-{idx}"),
                "name": nm, "width_m": _p3d_road_width_m(props, nm),
                "path": _p3d_round_ring(path),
                "mid": mid, "dist": dist if dist is not None else 0.0,
            })
    lines.sort(key=lambda x: x.get("dist") or 0.0)
    road_lines = _p3d_filter_road_lines(lines)

    # 1) 연속지적도 도로 필지(지목 '도') → 실제 도로 폴리곤
    poly_feats, _st_poly = _p3d_vworld_features("LP_PA_CBND_BUBUN", box, size=500, timeout=6.0, host_url=host_url)
    for idx, feat in enumerate(poly_feats or []):
        if not isinstance(feat, dict):
            continue
        props = feat.get("properties") if isinstance(feat.get("properties"), dict) else {}
        jibun = str(props.get("jibun") or "").strip()
        if not _p3d_is_road_jibun(jibun):
            continue
        polys = _geojson_polygons_to_latlng(feat.get("geometry"))
        if not polys:
            continue
        c = _p3d_centroid(polys[0][0])
        dist = _p3d_dist_m(clat, clng, c[0], c[1]) if c else None
        if dist is None or dist > r_box:
            continue
        name = ""
        best = None
        for ln in road_lines:
            if not ln.get("name"):
                continue
            if c and _p3d_point_in_ring(ln["mid"][0], ln["mid"][1], polys[0][0]):
                name = ln["name"]
                break
            d2 = _p3d_dist_m(c[0], c[1], ln["mid"][0], ln["mid"][1]) if c else None
            if d2 is not None and (best is None or d2 < best[0]):
                best = (d2, ln["name"])
        if not name and best and best[0] <= 15.0:
            name = best[1]
        roads.append({
            "id": str(feat.get("id") or f"road-poly-{idx}"), "kind": "polygon",
            "name": name, "jibun": jibun[:40], "pnu": str(props.get("pnu") or "")[:19],
            "width_m": None, "dist_m": round(dist, 1),
            "polygons": [[_p3d_round_ring(ring) for ring in poly] for poly in polys],
        })
    if roads:
        source = "vworld_LP_PA_CBND_BUBUN"
    else:
        for ln in road_lines[:PARCEL_3D_MAX_ROADS]:
            roads.append({
                "id": ln["id"], "kind": "line", "name": ln["name"], "jibun": "", "pnu": "",
                "width_m": ln["width_m"], "dist_m": round(ln["dist"], 1), "path": ln["path"],
            })
        if roads:
            source = "vworld_LT_L_SPRD"
    return roads[:PARCEL_3D_MAX_ROADS], source, road_lines[:PARCEL_3D_MAX_ROAD_LINES]


def _p3d_target_polygons(pnu, host_url=""):
    """VWorld 연속지적도에서 PNU 필지 경계 조회 → (polygons, jibun, addr)."""
    if not pnu or not re.fullmatch(r"\d{19}", pnu):
        return [], "", ""
    key = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if not key:
        return [], "", ""
    domain = _vworld_domain(host_url)
    try:
        r = requests.get(
            "https://api.vworld.kr/req/data",
            params={
                "service": "data", "request": "GetFeature", "data": "LP_PA_CBND_BUBUN",
                "key": key, "domain": domain, "attrFilter": f"pnu:=:{pnu}",
                "crs": "EPSG:4326", "format": "json", "geometry": "true", "attribute": "true", "size": "10",
            },
            headers={"Referer": domain + "/", "User-Agent": "Mozilla/5.0"}, timeout=6,
        )
        if r.status_code != 200:
            return [], "", ""
        d = r.json()
        resp = d.get("response") if isinstance(d, dict) else None
        if not isinstance(resp, dict) or resp.get("status") != "OK":
            return [], "", ""
        feats = (((resp.get("result") or {}).get("featureCollection") or {}).get("features")) or []
        polys, jibun, addr = [], "", ""
        for feat in feats:
            if not isinstance(feat, dict):
                continue
            polys.extend(_geojson_polygons_to_latlng(feat.get("geometry")))
            props = feat.get("properties") or {}
            if isinstance(props, dict):
                jibun = jibun or str(props.get("jibun") or props.get("jibun_nm") or "").strip()
                addr = addr or str(props.get("addr") or props.get("addr_nm") or "").strip()
        return polys, jibun, addr
    except Exception:
        return [], "", ""


def _p3d_approx_blocks(lat, lng, radius_m, seed_text=""):
    """VWorld 응답이 없을 때 쓰는 개략 주변 매스 — 실명·주소 없이 결정적 의사난수 블록만 만든다."""
    import random
    try:
        seed = abs(hash(str(seed_text or f"{lat:.5f},{lng:.5f}"))) % (2 ** 31)
    except Exception:
        seed = 12345
    rnd = random.Random(f"bibi3d:{seed}:{round(lat, 5)}:{round(lng, 5)}")
    out = []
    r_eff = max(40.0, float(radius_m))
    for i in range(16):
        ang = (i / 16.0) * 2 * math.pi + rnd.uniform(-0.18, 0.18)
        dist = rnd.uniform(max(16.0, r_eff * 0.30), max(28.0, r_eff * 0.92))
        dn = dist * math.cos(ang)
        de = dist * math.sin(ang)
        dy = dn / 111320.0
        dx = de / (111320.0 * math.cos(math.radians(float(lat))))
        clat = float(lat) + dy
        clng = float(lng) + dx
        w = rnd.uniform(7.0, 14.0)  # 동서 m
        d = rnd.uniform(7.0, 14.0)  # 남북 m
        rot = rnd.uniform(-0.35, 0.35)
        h = rnd.choice([7.0, 10.0, 13.0, 16.0, 20.0, 24.0]) + rnd.uniform(-1.5, 2.5)
        # 사각형 네 꼭짓점(로컬 m → 위경도)
        corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
        ring = []
        for (ex, ny) in corners:
            rx = ex * math.cos(rot) - ny * math.sin(rot)
            ry = ex * math.sin(rot) + ny * math.cos(rot)
            ring.append([round(clat + ry / 111320.0, 7), round(clng + rx / (111320.0 * math.cos(math.radians(clat))), 7)])
        out.append({
            "id": f"approx-{i + 1}", "name": "", "purps": "", "height_m": round(max(4.0, min(60.0, h)), 1),
            "height_source": "approx", "floors": max(1, int(round(h / 3.3))), "under_floors": 0,
            "polygons": [[ring]], "approx": True,
        })
    return out


@app.get("/api/parcel_3d_context")
def parcel_3d_context():
    """[2026.12.29.2] 무료 3D 신축 매스 뷰어용 주변 건물 컨텍스트.
    · 로그인 필수(_MAP_API_PROTECTED). 반경 80m 이내 실제 건물 윤곽·높이 → 없으면 개략 매스(approximate=True)."""
    pnu = (request.args.get("pnu") or "").strip()
    if pnu and not re.fullmatch(r"\d{19}", pnu):
        return jsonify(ok=False, error="PNU(19자리 숫자) 형식이 올바르지 않습니다."), 400
    lat = _p3d_num(request.args.get("lat"))
    lng = _p3d_num(request.args.get("lng"))
    try:
        radius = int(float(request.args.get("radius") or PARCEL_3D_RADIUS_M))
    except Exception:
        radius = PARCEL_3D_RADIUS_M
    radius = max(30, min(120, radius))
    if lat is not None and lng is not None:
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            return jsonify(ok=False, error="좌표 형식이 올바르지 않습니다."), 400
    elif not pnu:
        return jsonify(ok=False, error="pnu 또는 lat·lng가 필요합니다."), 400
    ckey = f"vworld_3d_{PARCEL_3D_CACHE_VERSION}:{pnu or 'xy'}:{'' if lat is None else round(lat, 5)}:{'' if lng is None else round(lng, 5)}:{radius}"
    hit = _cache_read(ckey, PARCEL_3D_TTL_SEC)
    if isinstance(hit, dict) and hit.get("ok"):
        out = dict(hit)
        out["cached"] = True
        return jsonify(out)

    host_url = request.host_url
    target_polys = []
    jibun = ""
    addr = ""
    if pnu:
        target_polys, jibun, addr = _p3d_target_polygons(pnu, host_url)
    # 대상 중심: 전달 좌표 → 필지 경계 중심 순으로 결정
    center = None
    if lat is not None and lng is not None:
        center = (float(lat), float(lng))
    elif target_polys:
        c = _p3d_centroid(target_polys[0][0])
        if c:
            center = c
    if not center:
        return jsonify(ok=False, error="필지 좌표를 확인하지 못했습니다. 지도를 다시 조회한 뒤 시도해 주세요.", approximate=True, target={"pnu": pnu, "polygons": []}, buildings=[])

    clat, clng = center[0], center[1]
    buildings = []
    target_buildings = []   # [2027.01.02.1] .88 5번 — 대상 필지 안 기존 건물(리모델링 3D 실제 외곽)
    source = ""
    approximate = False
    fallback_reason = ""
    vworld_status = ""

    # VWorld 조회 — 반경을 위경도 상자로 바꿔 BOX 조회 후 실제 거리로 거른다.
    key_exists = bool((os.environ.get("VWORLD_API_KEY") or "").strip())
    if key_exists:
        d_lat = radius / 111320.0
        d_lng = radius / (111320.0 * max(0.2, math.cos(math.radians(clat))))
        box = f"BOX({clng - d_lng:.6f},{clat - d_lat:.6f},{clng + d_lng:.6f},{clat + d_lat:.6f})"
        feats = []
        for layer in ("LT_C_BLDGINFO", "LT_C_SPBD"):
            feats, vworld_status = _p3d_vworld_features(layer, box, size=400, timeout=6.0, host_url=host_url)
            if feats:
                source = f"vworld_{layer}"
                break
        if feats:
            for idx, feat in enumerate(feats):
                if not isinstance(feat, dict):
                    continue
                props = feat.get("properties") or {}
                if not isinstance(props, dict):
                    props = {}
                polys = _geojson_polygons_to_latlng(feat.get("geometry"))
                if not polys:
                    continue
                c = _p3d_centroid(polys[0][0])
                if not c:
                    continue
                bl, bg = c
                dist = _p3d_dist_m(clat, clng, bl, bg)
                if dist is None or dist > radius:
                    continue
                # [2027.01.02.2] .89 공통 8번 — 대상 필지 안의 건물(철거 대상 기존 건물)은 주변 매스에서 제외.
                #   기존: 첫 다각형의 경계상자 중앙 한 점만 판정 → L자 건물·경계 걸친 별동(B동)이 빠지던 문제.
                #   수정: 폴리곤 중심(면적 가중)·꼭지점·변 중점 샘플로 판정 + VWorld pnu 일치도 대상으로.
                fpnu = str(props.get("pnu") or "").strip()
                in_target = _p3d_building_in_target(polys, target_polys) or bool(pnu and fpnu == pnu)
                height_m, hsrc, floors, ugr, name, purps = _p3d_building_metrics(props)
                _clean_polys = []
                for _pl in polys:
                    if not _pl:
                        continue
                    _r0 = _p3d_ring_clean(_pl[0])
                    if len(_r0) >= 3:
                        _clean_polys.append([[list(q) for q in _r0]] + [[list(q) for q in _p3d_ring_clean(h)] for h in _pl[1:] if len(_p3d_ring_clean(h)) >= 3])
                if _clean_polys:
                    polys = _clean_polys
                _area_m2 = max([_p3d_ring_area_m2(pl[0]) for pl in polys if pl] or [0.0])
                bld_rec = {
                    "id": str(feat.get("id") or f"bldg-{idx}"), "name": name, "purps": purps,
                    "height_m": height_m, "height_source": hsrc, "floors": floors or 0, "under_floors": ugr or 0,
                    "polygons": polys, "dist_m": round(dist, 1), "pnu": fpnu, "area_m2": round(_area_m2, 1),
                }
                # [2027.01.02.1] .88 5번 — 대상 필지 안 건물은 주변 매스에서는 빼되, 리모델링 3D 실제 외곽으로 따로 내려준다
                if in_target:
                    target_buildings.append(bld_rec)
                    continue
                buildings.append(bld_rec)
            # 대상 건물은 큰 것부터(동 매칭 안정) · 같은 건물(feature id) 중복 제거
            _seen_tb = set()
            _tb_dedup = []
            for _tb in sorted(target_buildings, key=lambda b: (-(b.get("area_m2") or 0), str(b.get("id") or ""))):
                _k_tb = str(_tb.get("id") or "") + "|" + str(round(float((_tb.get("area_m2") or 0)), 1))
                if _k_tb in _seen_tb:
                    continue
                _seen_tb.add(_k_tb)
                _tb_dedup.append(_tb)
            target_buildings = _tb_dedup
            buildings.sort(key=lambda b: b.get("dist_m") or 0)
            buildings = buildings[:PARCEL_3D_MAX_BUILDINGS]
        if not buildings:
            fallback_reason = "no_buildings" if vworld_status in ("ok", "not_found") else (vworld_status or "vworld_unavailable")
    else:
        fallback_reason = "no_key"

    if not buildings:
        approximate = True
        buildings = _p3d_approx_blocks(clat, clng, radius, seed_text=pnu or "")
        source = "approx_blocks"

    # [2026.12.29.3] 실제 도로 — 실패해도 3D 뷰어는 그대로 동작하도록 안전 폴백
    roads = []
    roads_source = ""
    road_lines = []
    if key_exists:
        try:
            roads, roads_source, road_lines = _p3d_roads(clat, clng, radius, host_url=host_url)
        except Exception:
            roads, roads_source, road_lines = [], "", []

    payload = {
        "ok": True, "pnu": pnu, "center": [round(clat, 7), round(clng, 7)],
        "target": {"pnu": pnu, "polygons": target_polys, "jibun": jibun, "addr": addr},
        "target_buildings": target_buildings, "target_buildings_count": len(target_buildings),
        "buildings": buildings, "roads": roads, "roads_source": roads_source, "roads_count": len(roads),
        "road_lines": road_lines, "road_lines_count": len(road_lines),
        "approximate": approximate, "source": source or "approx_blocks",
        "fallback_reason": fallback_reason, "radius_m": radius, "count": len(buildings),
        "cached": False,
        "note": ("VWorld GIS건물통합정보 실데이터(윤곽·높이·층수) 반경 %dm" % radius) if not approximate
                else ("개략 주변 매스 — VWorld 건물 자료를 불러오지 못해 위치·규모를 개략적으로 표시합니다(%s)" % (fallback_reason or "fallback")),
    }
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


def _osm_static_jpeg(lat, lng, z, w, h):
    """[2026.12.30.2] 37번 — OSM 타일 3×3 합성 정적 지도(키 불필요 · 카카오 정적 지도 실패 시 폴백)."""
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
    w = max(200, min(760, int(w or 720)))
    h = max(150, min(760, int(h or 460)))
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
    return buf.getvalue()


@app.get("/api/parcel_static_map")
def parcel_static_map():
    """[2026.12.30.2] 37번 — 사업성 분석 리포트 물건 소개 페이지용 정적 위치 지도 이미지.

    카카오 정적 지도(REST 키는 서버에만 보관) → 실패 시 OSM 타일 합성(키 불필요) 순서.
    7일 캐시(live_cache) · 로그인 필수(_MAP_API_PROTECTED). API 키는 응답·로그에 내보내지 않는다.
    """
    try:
        lat = float(request.args.get("lat", ""))
        lng = float(request.args.get("lng", ""))
    except Exception:
        return jsonify(ok=False, error="lat_lng_required"), 400
    if not (-90 < lat < 90 and -180 < lng < 180):
        return jsonify(ok=False, error="lat_lng_invalid"), 400
    try:
        w = max(200, min(1000, int(float(request.args.get("w", "720")))))
        h = max(150, min(800, int(float(request.args.get("h", "460")))))
        lv = max(1, min(15, int(float(request.args.get("level", "3")))))
        oz = max(12, min(18, int(float(request.args.get("z", "17")))))
    except Exception:
        w, h, lv, oz = 720, 460, 3, 17
    ckey = f"static_map:{round(lat, 6)}:{round(lng, 6)}:{w}x{h}:{lv}:{oz}"
    hit = _cache_read(ckey, 7 * 86400)
    if hit and hit.get("b64"):
        try:
            return Response(base64.b64decode(hit["b64"]), mimetype=hit.get("mime") or "image/jpeg",
                            headers={"Cache-Control": "private, max-age=86400"})
        except Exception:
            pass
    mime = "image/jpeg"
    data = None
    key = (os.environ.get("KAKAO_REST_API_KEY") or KAKAO_REST_API_KEY or "").strip()
    if key:
        try:
            r = requests.get(
                "https://dapi.kakao.com/v2/maps/staticmap",
                params={"center": f"{lng},{lat}", "size": f"{w}x{h}", "format": "jpg", "scale": "1",
                        "lv": str(lv), "markers": f"location:{lng},{lat}|option:false"},
                headers={"Authorization": f"KakaoAK {key}"}, timeout=5,
            )
            ct = (r.headers.get("Content-Type") or "").lower()
            if r.status_code == 200 and r.content and ("image" in ct):
                data = r.content
                mime = "image/jpeg" if ("jpeg" in ct or "jpg" in ct) else "image/png"
        except Exception:
            data = None
    if data is None:
        try:
            data = _osm_static_jpeg(lat, lng, oz, w, h)
            mime = "image/jpeg"
        except Exception:
            data = None
    if data is None:
        return jsonify(ok=False, error="static_map_unavailable"), 502
    try:
        _cache_write(ckey, {"b64": base64.b64encode(data).decode("ascii"), "mime": mime})
    except Exception:
        pass
    return Response(data, mimetype=mime, headers={"Cache-Control": "private, max-age=86400"})


# ─────────────────────────────────────────────────────────────────────────────
# [2026.12.26.4] 공동주택 전유부 호실 · 평형별 추정시세 · 사업성 분석 · 등기부 OCR
# ─────────────────────────────────────────────────────────────────────────────
# 전유부·동별 전유부·동별 층별현황 헬퍼는 building_api.py (2026.12.27.5 2단계 분리)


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
    """아파트(·다평형 공동주택) 전용면적 그룹(평형)별 추정시세 — 각 그룹의 최근 실거래 중앙값으로 계산.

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


def _build_years_for_pnus(pnus, budget_sec=6.0, max_pnu=24, workers=4):
    """표본 필지(pnu)별 건축연도(buildYear) — 핀테이트 필지 실거래(parcel-trades) 7일 캐시를 재사용한다.
    · 응답 표본이 많아도 최대 max_pnu 필지·전체 시간 예산(budget_sec) 안에서만 조회하고, 못 받은 필지는 건너뛴다.
    · [2027.01.01.13] .79 3번 — 분양가 표본의 연식 범위(YYYY~YYYY년식)를 화면 근거에 노출하기 위한 보강."""
    out = {}
    t0 = time.time()
    seen = []
    for p in pnus or []:
        p = str(p or "")
        if len(p) == 19 and p.isdigit() and p not in seen:
            seen.append(p)
    targets = seen[:max_pnu]
    if not targets or _fintate_rate_limited():
        return out

    def _one(p):
        if _fintate_rate_limited():
            return p, None
        try:
            bundle, _ok, _src = _fintate_parcel_bundle_ex(p)
        except Exception:
            return p, None
        for row in (bundle.get("rows") or []):
            try:
                by = int(row.get("buildYear") or 0)
            except Exception:
                by = 0
            if 1900 <= by <= 2100:
                return p, by
        return p, None

    try:
        from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED
        ex = ThreadPoolExecutor(max_workers=workers)
        futs = [ex.submit(_one, p) for p in targets]
        try:
            done, not_done = wait(futs, timeout=budget_sec, return_when=FIRST_COMPLETED)
            while True:
                for f in list(done):
                    try:
                        p, by = f.result()
                        if by:
                            out[p] = by
                    except Exception:
                        pass
                if not not_done or (time.time() - t0) > budget_sec:
                    break
                done, not_done = wait(not_done, timeout=max(0.05, budget_sec - (time.time() - t0)), return_when=FIRST_COMPLETED)
        finally:
            ex.shutdown(wait=False)
    except Exception:
        return out
    return out


def _median_unit_from_dots(dots, with_samples=False):
    entries = []
    for x in dots or []:
        try:
            amt = float(x.get("dealAmount") or 0)
            area = float(x.get("area") or 0) or float(x.get("landArea") or 0)
        except Exception:
            continue
        if amt > 0 and area > 0:
            raw_unit = amt / 10000.0 / (area / PY_SQM)
            entries.append({
                "unitRaw": raw_unit,
                "dealDate": str(x.get("dealDate") or "")[:10],
                "areaM2": round(area, 2),
                "amountMan": int(round(amt / 10000.0)),
                "unitManPy": round(raw_unit, 1),
                "pnu": str(x.get("pnu") or ""),
                "buildYear": None,
            })
    if not entries:
        return None
    units = sorted(e["unitRaw"] for e in entries)
    out = {
        "unit_man_py": round(_pct(units, 0.5), 1),
        "low": round(_pct(units, 0.25), 1),
        "high": round(_pct(units, 0.75), 1),
        "n": len(units),
    }
    if with_samples:
        years = _build_years_for_pnus([e["pnu"] for e in entries])
        for e in entries:
            if e["pnu"] in years:
                e["buildYear"] = years[e["pnu"]]
        ys = sorted(e["buildYear"] for e in entries if e.get("buildYear"))
        out["samples"] = sorted(entries, key=lambda e: e["unitRaw"])
        out["year_checked"] = len(ys)
        # 연식 범위는 표본 전체의 건축연도를 확인했을 때만 공개한다(일부만 확인된 범위를 전체인 척 표시하지 않는다)
        out["year_min"] = ys[0] if (ys and len(ys) == len(entries)) else None
        out["year_max"] = ys[-1] if (ys and len(ys) == len(entries)) else None
    return out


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
            res_sale = _median_unit_from_dots(rd, with_samples=True)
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
                # [2027.01.01.13] .79 3번 — 분양 평당가 표본 내역(건수·연식 범위·거래일·전용면적·금액·평당가)
                "sale_samples": res_sale.get("samples") or [],
                "sale_year_min": res_sale.get("year_min"),
                "sale_year_max": res_sale.get("year_max"),
                "sale_sample_n": res_sale.get("n") or len(res_sale.get("samples") or []),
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


@app.get("/api/ocr_diag")
def ocr_diag():
    """비민감 읽기 전용 OCR 진단 — 파이썬·패키지 import·RapidOCR 초기화·내장 셀프테스트(선택). env·개인정보는 반환하지 않는다."""
    return jsonify(ocr_diag_payload(
        init=(request.args.get("init") or "").strip().lower() in ("1", "true", "yes"),
        selftest=(request.args.get("selftest") or "").strip().lower() in ("1", "true", "yes"),
    ))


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


# ── [2027.01.02.4] .91 5번 — 매물관리 확인·설명서 자동 채움 전용 경량 필지 기본값 ─────────────
#   기존 fetchLegalParcelPrefill 이 /api/lookup 전체 파이프라인(실거래·유사거래·직방 매물·상가정보·추정시세)을
#   통째로 호출해 5초 이상 걸리던 것을, 토지·건축물대장 기본값만 돌려주는 전용 경로로 바꾼다.
#   · 실거래 · 유사거래 · 직방 매물 · 소상공인 상가정보 · 추정시세 계산은 절대 호출하지 않는다.
#   · /api/lookup SWR 캐시(같은 주소)나 PNU·토지이음 장기 캐시가 이미 있으면 외부 호출 없이 즉시 꺼낸다.
#   · 사용하는 필드: jimok · landArea · zone · bcr · far · structure · mainPurpose · jigaTotalText ·
#     official_won · official_ym · roadCond · parkingCount (+ 클라이언트 호환용 land · building 부분집합)
LEGAL_PREFILL_KEYS = ("jimok", "landArea", "zone", "bcr", "far", "structure", "mainPurpose",
                      "jigaTotalText", "official_won", "official_ym", "roadCond", "parkingCount")


def _prefill_num(v):
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def _prefill_jiga_text(official_won, official_ym, land_area):
    """개별공시지가 ㎡당 + 총액 텍스트(매물관리 기존 manager.js legalFmtWon 표기와 같은 모양)."""
    won = _prefill_num(official_won)
    if won <= 0:
        return ""
    txt = f"㎡당 {int(round(won)):,}원"
    if str(official_ym or "").strip():
        txt += f" ({str(official_ym).strip()} 기준)"
    if _prefill_num(land_area) > 0:
        total = int(round(won * _prefill_num(land_area)))
        eok, man = total // 100000000, int(round((total % 100000000) / 10000.0))
        parts = []
        if eok:
            parts.append(f"{eok:,}억")
        if man:
            parts.append(f"{man:,}만원")
        txt += f" · 공시지가 총액 {' '.join(parts) if parts else f'{total:,}원'}"
    return txt


def _legal_prefill_land_slim(land):
    if not isinstance(land, dict):
        return {}
    keep = ("pnu", "loc", "jimok", "area", "zone", "road_side", "official_won", "official_ym",
            "trend", "trend_labels", "jiga_text", "use_zone", "limitations")
    return {k: land.get(k) for k in keep if land.get(k) is not None}


def _legal_prefill_building_slim(building):
    if not isinstance(building, dict):
        return {}
    keep = ("bld_nm", "main_purps", "strct", "bc_rat", "vl_rat", "grnd_flr", "ugrnd_flr",
            "parking_cnt", "tot_area", "arch_area", "plat_area", "use_apr_day", "plat_plc", "new_plat_plc")
    return {k: building.get(k) for k in keep if building.get(k) is not None}


def _legal_prefill_out(q, address, pnu, land, building, lat=None, lng=None, from_cache=False, t0=None):
    l, b = (land or {}), (building or {})
    official_won = _prefill_num(l.get("official_won"))
    if not (official_won > 0) and isinstance(l.get("trend"), list) and l.get("trend"):
        official_won = _prefill_num(l.get("trend")[-1]) * 10000
    land_area = _prefill_num(l.get("area") or l.get("parea"))
    official_ym = str(l.get("official_ym") or "").strip()
    lim = l.get("limitations") if isinstance(l.get("limitations"), dict) else {}
    bcr_lim = (lim.get("bcr") or {}).get("pct") if isinstance(lim.get("bcr"), dict) else 0
    far_lim = (lim.get("far") or {}).get("pct") if isinstance(lim.get("far"), dict) else 0
    out = {
        "ok": True, "q": q, "address": address or q, "pnu": pnu or "",
        "lat": lat, "lng": lng, "from_cache": bool(from_cache),
        "jimok": str(l.get("jimok") or "").strip(),
        "landArea": land_area or "",
        "zone": str(l.get("zone") or l.get("use_zone") or "").strip(),
        "bcr": _prefill_num(b.get("bc_rat") or b.get("bcr") or bcr_lim),
        "far": _prefill_num(b.get("vl_rat") or b.get("far") or far_lim),
        "structure": str(b.get("strct") or b.get("structure") or "").strip(),
        "mainPurpose": str(b.get("main_purps") or b.get("main_purpose") or "").strip(),
        "jigaTotalText": str(l.get("jiga_text") or "").strip() or _prefill_jiga_text(official_won, official_ym, land_area),
        "official_won": official_won or 0,
        "official_ym": official_ym,
        "roadCond": str(l.get("road_side") or l.get("road_cond") or "").strip(),
        "parkingCount": int(_prefill_num(b.get("parking_cnt") or b.get("parkingTotal") or 0)),
        "land": _legal_prefill_land_slim(l),
        "building": _legal_prefill_building_slim(b),
    }
    out["elapsed_ms"] = int(round((time.time() - (t0 or time.time())) * 1000))
    return out


def _legal_parcel_prefill_payload(q="", lat=None, lng=None, host_url=""):
    """토지·건축물 기본값만 돌려주는 경량 필지 prefill(실거래·유사거래·직방·상가정보·추정시세 호출 0)."""
    t0 = time.time()
    q_norm = _normalize_lookup_query(str(q or "")) or str(q or "").strip()
    # 1) 같은 주소의 /api/lookup SWR 캐시(신선·stale 모두) → 외부 호출 0으로 즉시 응답
    if q_norm:
        for lz in (True, False):
            try:
                ent = _swr_get(q_norm, lz)
            except Exception:
                ent = None
            pl = (ent or {}).get("payload")
            if not isinstance(pl, dict) or not pl.get("ok"):
                continue
            ln = pl.get("land") if isinstance(pl.get("land"), dict) else {}
            bd = pl.get("building") if isinstance(pl.get("building"), dict) else {}
            if not (ln.get("jimok") or ln.get("area") or bd):
                continue
            place = pl.get("place") if isinstance(pl.get("place"), dict) else {}
            pnu = str(pl.get("store_pnu") or place.get("pnu") or ln.get("pnu") or "").strip()
            return _legal_prefill_out(q_norm, place.get("address") or q, pnu, ln, bd,
                                      lat=place.get("lat"), lng=place.get("lng"), from_cache=True, t0=t0)
    # 2) 좌표·주소·PNU 확인 — PNU 30일 캐시 → 지오코딩(캐시) → 좌표 역지오코딩 순
    address, pnu = q_norm, ""
    f_lat, f_lng = lat, lng
    found = None
    if q_norm:
        pc = _lc_get("pnu", q_norm)
        if isinstance(pc, dict) and isinstance(pc.get("found"), dict):
            found = dict(pc["found"])
    if found is None and q_norm:
        try:
            places = run_maps_lookup(q_norm)
        except Exception:
            places = []
        if places:
            found = dict(places[0])
    if found:
        address = found.get("address") or q_norm or address
        pnu = str(found.get("pnu") or "")
        if found.get("lat") is not None:
            f_lat, f_lng = found.get("lat"), found.get("lng")
        road_like = _is_road_name_address(q_norm) or _is_road_name_address(address)
        if (road_like or not extract_jibun(address)) and f_lat and f_lng:
            # [2027.01.02.6] .93 1번 — 좌표 → 필지 판정은 브이월드 POINT 1순위 · 카카오 폴백(단일 헬퍼)
            pt = _resolve_point_parcel(f_lat, f_lng, host_url)
            if pt.get("addr"):
                address = pt["addr"]
            if pt.get("pnu"):
                pnu = pt["pnu"]
    elif f_lat and f_lng and (not q_norm or not found):
        # 주소 없이 좌표만 온 경우 — 브이월드 POINT 1순위 역지오코딩으로 주소·PNU 확보(카카오 폴백)
        pt = _resolve_point_parcel(f_lat, f_lng, host_url)
        if pt.get("addr"):
            address = pt["addr"]
            pnu = pt.get("pnu") or pnu
    if isinstance(pnu, str) and len(pnu) != 19:
        pnu = ""
    if not pnu and address:
        pnu = pnu_from_query(address) or pnu_from_query(q_norm) or ""
        pnu = pnu or ""
    if pnu:
        pnu = _reconcile_pnu_with_jibun(
            pnu,
            extract_jibun(address) or extract_jibun(q_norm),
            _is_san_jibun_text(address) or _is_san_jibun_text(q_norm),
        )
    if not address:
        return {"ok": False, "error": "주소나 좌표를 확인하지 못했습니다.", "elapsed_ms": int(round((time.time() - t0) * 1000))}
    # 3) 건축물대장(로컬 색인 → 핀테이트 → 콘마켓) · 토지이음(30일 캐시) — 실거래·직방·상가정보 호출 없음
    try:
        building = find_building(q_norm or address, address)
    except Exception:
        building = None
    if not building and isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit():
        try:
            det = _fintate_parcel_detail(pnu)
        except Exception:
            det = None
        if det is not None:
            try:
                fb = _fintate_building_to_fields(det, pnu, q_norm, address)
            except Exception:
                fb = None
            if fb:
                _fb_jb = extract_jibun(fb.get("plat_plc") or "")
                _addr_jb = extract_jibun(address) or extract_jibun(q_norm)
                if _addr_jb and _fb_jb and (_fb_jb != _addr_jb or _is_san_jibun_text(fb.get("plat_plc") or "") != (_is_san_jibun_text(address) or _is_san_jibun_text(q_norm))):
                    fb = None
            if fb:
                building = fb
        else:
            try:
                cm_bld = _cm_current_building(pnu)
            except Exception:
                cm_bld = None
            if cm_bld:
                building = _cm_building_to_fields(cm_bld, pnu, q_norm, address)
    land = None
    try:
        land = fetch_eum_land(address, q_norm or address, bcode_hint=((pnu[:10] if len(pnu) == 19 else "")))
    except Exception:
        land = None
    if isinstance(land, dict) and not land.get("pnu"):
        land["pnu"] = pnu
    if not pnu and isinstance(land, dict):
        pnu = str(land.get("pnu") or "")
    if not building and not (isinstance(land, dict) and (land.get("jimok") or land.get("area"))):
        return {"ok": False, "error": "토지·건축물 기본 정보를 확인하지 못했습니다.",
                "address": address, "q": q_norm, "elapsed_ms": int(round((time.time() - t0) * 1000))}
    return _legal_prefill_out(q_norm, address, pnu, land, building, lat=f_lat, lng=f_lng, from_cache=False, t0=t0)


@app.get("/api/legal_parcel_prefill")
def legal_parcel_prefill():
    """[2027.01.02.4] .91 5번 — 매물관리 확인·설명서 자동 채움 경량 엔드포인트.
    GET ?q=<주소> 또는 ?lat=&lng= → 토지·건축물 기본값만(실거래·유사거래·직방 매물·상가정보·추정시세 0회)."""
    q = (request.args.get("q") or "").strip()
    lat_a, lng_a = request.args.get("lat"), request.args.get("lng")
    lat = lng = None
    if lat_a is not None and lng_a is not None:
        try:
            lat, lng = float(lat_a), float(lng_a)
        except Exception:
            return jsonify(ok=False, error="좌표 형식이 올바르지 않습니다."), 400
    if not q and lat is None:
        return jsonify(ok=False, error="주소나 좌표를 입력해 주세요."), 400
    out = _legal_parcel_prefill_payload(q, lat, lng, request.host_url)
    return jsonify(out), (200 if out.get("ok") else 404)


@app.get("/api/ledger_building")
def ledger_building():
    """[2027.01.01.20] .86 3번 — 건축물대장 보기 팝업 전용 건축HUB 원본(표제부 다동 전체·총괄표제부·층별개요·전유부·인허가 이력).
    사용자가 대장 버튼을 눌렀을 때만 호출(일반 필지 첫 조회 흐름·속도 무변) · 30일 장기 캐시 · 실패 시 ok=False 로 폴백."""
    pnu = (request.args.get("pnu") or "").strip()
    if not (len(pnu) == 19 and pnu.isdigit()):
        return jsonify(ok=False, error="필지번호(PNU)가 필요합니다.", source_kind="bldhub", titles=[]), 400
    info = _ledger_building_info(pnu)
    res = dict(info)
    res["ok"] = bool(info.get("ok"))
    return jsonify(res)


@app.get("/api/biz_status")
def biz_status():
    """[2026.12.27.1] 사업자등록번호 국세청 상태조회(선택) — DATA_GO_KR_KEY로 odcloud nts-businessman/status 호출.
    (본체는 legal_api.biz_status_payload — 2026.12.27.5 2단계 분리, 응답·상태코드 동일)

    키 미신청·미승인·쿼터초과(403/404 등)여도 UI가 깨지지 않게 ok=False + 형식 검증 결과만 돌려준다.
    """
    out, status = biz_status_payload(request.args.get("bno"))
    return jsonify(out), status


def _feasibility_type(prop_kind, building=None, land=None):
    """[2026.12.30.2] 37번 — 사업성 분석 대상 유형 분류.

    A. 토지 — 나대지·전·답·임야 등 건물 없는 토지 필지
    B. 통건물 — 일반건축물 통건물(단독·다가구·상가건물·근린생활시설·상가주택·공장/창고 등 호실형이 아닌 건물)
    C. 호실형 — 아파트·오피스텔·연립/다세대·구분상가(집합건축물 전유부)
    D. 도로·학교·기타 — 도로 필지, 기타(학교 등), 유형 미확인
    map.js 의 feasibilityTypeOf 와 같은 기준을 쓴다(client 분류와 일관).
    """
    jimok = str((land or {}).get("jimok") or "").strip()
    if jimok in ("도로", "도") or jimok.startswith("도로"):
        return "D"
    pk = str(prop_kind or "").strip()
    if not pk or pk == "기타":
        return "D"
    if pk == "토지":
        return "A"
    if any(k in pk for k in ("아파트", "오피스텔", "연립", "다세대")):
        return "C"
    if any(k in pk for k in ("단독", "다가구", "상가", "상업", "업무", "근린", "근생", "공장", "창고")):
        b = building or {}
        rk = str(b.get("regstr_kind") or b.get("ledgerKind") or "").strip()
        mp = str(b.get("main_purps") or "").strip()
        if "집합" in rk:
            return "C"
        if any(k in mp for k in ("공동주택", "아파트", "오피스텔")):
            return "C"
        return "B"
    return "D"


def _feasibility_exclusion(prop_kind, building, land=None):
    """사업성 분석 제외 안내 — [2026.12.30.2] A 토지·B 통건물에만 표시. 호실형(C)·도로·학교·기타(D)는 숨긴다."""
    ftype = _feasibility_type(prop_kind, building, land)
    if ftype in ("A", "B"):
        return None
    jimok = str((land or {}).get("jimok") or "").strip()
    if jimok in ("도로", "도") or jimok.startswith("도로"):
        return {"kind": "road", "jimok": jimok, "text": "도로 필지는 건축이 불가능해 사업성 분석 대상이 아닙니다."}
    pk = str(prop_kind or "").strip()
    if pk == "기타":
        return {"kind": "other", "text": "기타 시설(학교 등)은 사업성 분석 대상이 아닙니다."}
    if ftype == "C":
        return {"kind": "unit_type", "text": "호실형(아파트·오피스텔·연립/다세대·구분상가)은 사업성 분석 대상이 아닙니다."}
    return {"kind": "unknown_kind", "text": "부동산 유형을 확인할 수 없어 사업성 분석을 표시하지 않습니다."}


@app.get("/api/legal_place")
def legal_place():
    """[2026.12.27.2] 확인·설명서 ⑤ 입지조건·⑦ 비선호시설 자동 조회."""
    lat = request.args.get("lat")
    lng = request.args.get("lng")
    out = _legal_place_info(lat, lng)
    return jsonify(out), (200 if out.get("ok") else 400)


def _arg_truthy(v):
    return str(v or "").strip().lower() in ("1", "true", "yes", "on")


# ── [2026.12.29.6] 조회 SWR(Stale-While-Revalidate) 캐시 — 메모리 + SQLite(디스크) ──────────
#   · 필지(주소 q + lazy 모드) 단위로 완성 payload 와 lazy 컨텍스트 스냅샷을 보관한다.
#   · 신선(fresh, 기본 12시간) 이면 외부 호출 0으로 즉시 반환(0.1~0.3초)
#   · 오래된(stale, 기본 7일 이내) 캐시는 즉시 반환 + 백그라운드 스레드로 조용히 갱신
#   · refresh=1 요청은 캐시를 무시하고 동기 강제 갱신 후 캐시를 덮어쓴다.
_LOOKUP_SWR_FRESH_SEC = float(os.environ.get("LOOKUP_SWR_FRESH_SEC") or 12 * 3600)
_LOOKUP_SWR_STALE_SEC = float(os.environ.get("LOOKUP_SWR_STALE_SEC") or 7 * 86400)
_LOOKUP_SWR_MAX_MEM = 64
_LOOKUP_SWR_MEM = {}
_LOOKUP_SWR_LOCK = threading.Lock()
_LOOKUP_SWR_REFRESHING = set()
_LOOKUP_SWR_DB = os.path.join(DATA_DIR, "lookup_swr.sqlite3")


def _swr_addr_canon(q):
    """[2026.12.31.19] .65 — SWR 키용 필지 주소 정규화(단일 출처).
    같은 필지를 가리키는 표기 차이를 하나의 키로 만든다.
      예) '부산 동래구 사직동 98-8' == '부산광역시 동래구 사직동 98-8번지' == '부산광역시 동래구 사직동 98-8 (사직동)'
          == '부산광역시동래구사직동98-8' == '부산광역시 동래구 사직동 98-08'
    · 이미 있는 주소 정규화 헬퍼(_normalize_lookup_query → _addr_canon)를 그대로 조합한다(중복 구현 없음):
      붙여쓴 동·지번·시군구 분리 → 시도 약칭↔정식명 통일 · 부기 괄호 제거 · '번지' 제거 · 공백 제거 · 지번 선행 0 정리.
    · 시·군·구(지역)를 통째로 생략한 표기(예: '사직동 98-8')는 다른 시도의 같은 이름 동·지번과 구분할 수 없어
      합치지 않는다(그 표기는 SWR 미스 → 재계산 후 같은 필지 항목을 덮어쓴다).
    """
    s = _normalize_lookup_query(str(q or ""))
    c = _addr_canon(s)
    if c:
        return c
    return re.sub(r"\s+", " ", str(q or "").strip()).lower()


def _swr_key(q, lazy):
    """[2026.12.31.19] .65 — SWR 키를 '주소 문자열'이 아니라 '정규화 주소'로 잡는다.
    같은 필지가 표기마다 다른 SWR 항목(다른 값)으로 갈리지 않게 한 필지 = 한 항목.
    [2026.12.31.18] .64 이전 키('lazy:<원문>')와는 접두사('lazy:a:')가 달라 섞이지 않는다(구 항목은 읽히지 않음)."""
    return ("lazy:" if lazy else "full:") + "a:" + _swr_addr_canon(q)


# ── [2026.12.31.19] .65 — 같은 필지(PNU)의 SWR 항목은 하나만: 표기가 달라 키가 다르면 옛 항목을 지운다 ────────────
#   · 색인 값은 ('k', <SWR 키 문자열>) 또는 ('s', <장기캐시 sha1 꼬리>) — 장기캐시에서만 발견한 항목은 원래 키 문자열을
#     되돌릴 수 없어(sha1) 해시 꼬리로만 가리킨다.
_SWR_PNU_INDEX = None
_SWR_PNU_INDEX_LOCK = threading.Lock()


def _swr_payload_pnu(payload):
    """payload 에서 필지 PNU(19자리) — store_pnu 우선, 없으면 place.pnu."""
    if not isinstance(payload, dict):
        return ""
    p = str(payload.get("store_pnu") or "")
    if not (len(p) == 19 and p.isdigit()):
        pl = payload.get("place")
        p = str((pl.get("pnu") if isinstance(pl, dict) else "") or "")
    return p if (len(p) == 19 and p.isdigit()) else ""


def _swr_index_note(idx, key, payload, sha=""):
    pnu = _swr_payload_pnu(payload)
    if not pnu:
        return
    k = str(key or "")
    if k.startswith("full:"):
        slot = ("full:", pnu)
    elif k.startswith("lazy:"):
        slot = ("lazy:", pnu)
    else:
        return
    if k:
        idx.setdefault(slot, set()).add(("k", k))
    elif sha:
        idx.setdefault(slot, set()).add(("s", sha))


def _swr_pnu_index():
    """(모드, PNU) → SWR 항목 집합. 처음 한 번만 메모리·로컬 SQLite·장기 캐시를 훑어 복원한다."""
    global _SWR_PNU_INDEX
    with _SWR_PNU_INDEX_LOCK:
        if _SWR_PNU_INDEX is not None:
            return _SWR_PNU_INDEX
        idx = {}
        _SWR_PNU_INDEX = idx
    try:
        with _LOOKUP_SWR_LOCK:
            mem_items = list(_LOOKUP_SWR_MEM.items())
        for k, ent in mem_items:
            _swr_index_note(idx, k, (ent or {}).get("payload"))
    except Exception:
        pass
    try:
        conn = _swr_db()
        try:
            rows = conn.execute("SELECT key, payload FROM swr").fetchall()
        finally:
            conn.close()
        for k, pj in rows:
            try:
                _swr_index_note(idx, k, json.loads(pj) if pj else None)
            except Exception:
                pass
    except Exception:
        pass
    try:
        for rk in list(_lc_registry().keys()):
            if not str(rk).startswith(_LC_SWR_PREFIX):
                continue
            sha = str(rk)[len(_LC_SWR_PREFIX):]
            try:
                rec = _lc_get("swr", sha, count_hit=False)
            except Exception:
                rec = None
            if isinstance(rec, dict):
                _swr_index_note(idx, "", rec.get("payload"), sha=sha)
    except Exception:
        pass
    return idx


def _swr_drop_entry(slot, item):
    """SWR 항목 하나를 메모리·로컬 SQLite·장기 캐시에서 지운다."""
    kind, ref = item
    if kind == "k":
        k = ref
        with _LOOKUP_SWR_LOCK:
            _LOOKUP_SWR_MEM.pop(k, None)
        try:
            conn = _swr_db()
            try:
                conn.execute("DELETE FROM swr WHERE key = ?", (k,))
                conn.commit()
            finally:
                conn.close()
        except Exception:
            pass
        sha = _lc_swr_key(k)
    else:
        sha = ref
    try:
        dk = _lc_key("swr", sha)
        _lc_store_delete_many([dk])
        _lc_registry().pop(dk, None)
        _LC_L1.pop(dk, None)
    except Exception:
        pass


def _swr_purge_same_parcel(pnu, lazy, keep_key):
    """같은 PNU·같은 모드(lazy/full)의 다른 SWR 항목을 지운다 — 한 필지에 값이 다른 항목 두 개가 남지 않게.
    [2026.12.31.19] .65 — 구(.64) 형식 키로 남은 같은 필지 항목도 이때 함께 정리된다."""
    if not pnu:
        return 0
    slot = ("lazy:" if lazy else "full:", pnu)
    idx = _swr_pnu_index()
    items = [x for x in (idx.get(slot) or set()) if not (x[0] == "k" and x[1] == keep_key)]
    dropped = 0
    for it in items:
        try:
            _swr_drop_entry(slot, it)
            dropped += 1
        except Exception:
            pass
        (idx.get(slot) or set()).discard(it)
    return dropped


def _swr_db():
    conn = sqlite3.connect(_LOOKUP_SWR_DB, timeout=5)
    conn.execute("CREATE TABLE IF NOT EXISTS swr (key TEXT PRIMARY KEY, ts REAL, payload TEXT, ctx TEXT)")
    return conn


def _swr_mem_put(key, ent):
    with _LOOKUP_SWR_LOCK:
        _LOOKUP_SWR_MEM[key] = ent
        if len(_LOOKUP_SWR_MEM) > _LOOKUP_SWR_MAX_MEM:
            oldest = min(_LOOKUP_SWR_MEM.items(), key=lambda kv: kv[1].get("ts") or 0)[0]
            if oldest != key:
                _LOOKUP_SWR_MEM.pop(oldest, None)


def _swr_lc_store_key(q, lazy):
    """SWR 항목 → 장기 캐시(parcel_long_cache) kind="swr" 키(sha1). 재배포 후에도 신선 캐시 유지(작업3)."""
    return _lc_swr_key(_swr_key(q, lazy))


def _swr_class_ok(payload):
    """[2027.01.01.17] .83 1번 — 분류 규칙 버전(CLASSIFIER_VERSION)이 같은 조회 결과만 SWR 히트로 인정한다.
    분류 규칙이 바뀐 뒤(예: 자동차 → 공장·창고) 옛 prop_kind 를 담은 응답을 재사용하지 않게 한다."""
    return isinstance(payload, dict) and payload.get("classifier_version") == CLASSIFIER_VERSION


def _swr_lc_read(q, lazy):
    """장기 캐시에 영구 저장된 SWR 항목 → {ts, payload, ctx} 또는 None.
    partial 응답은 어떤 경우에도 돌려주지 않는다(_swr_put 의 partial skip 규칙 유지)."""
    try:
        rec = _lc_get("swr", _swr_lc_store_key(q, lazy), count_hit=False)
    except Exception:
        rec = None
    if not isinstance(rec, dict):
        return None
    payload = rec.get("payload")
    if not isinstance(payload, dict) or not payload.get("ok"):
        return None
    if not _swr_class_ok(payload):
        return None
    if payload.get("partial_blocked") or payload.get("live_partial"):
        return None
    try:
        ts = float(rec.get("ts") or 0)
    except Exception:
        ts = 0.0
    ctx = rec.get("ctx") if isinstance(rec.get("ctx"), dict) else None
    return {"ts": ts, "payload": payload, "ctx": ctx}


def _swr_get(q, lazy):
    key = _swr_key(q, lazy)
    now = time.time()
    with _LOOKUP_SWR_LOCK:
        hit = _LOOKUP_SWR_MEM.get(key)
    if hit and (now - float(hit.get("ts") or 0)) <= _LOOKUP_SWR_STALE_SEC and _swr_class_ok(hit.get("payload")):
        return hit
    try:
        conn = _swr_db()
        try:
            row = conn.execute("SELECT ts, payload, ctx FROM swr WHERE key = ?", (key,)).fetchone()
        finally:
            conn.close()
        if row and (now - float(row[0] or 0)) <= _LOOKUP_SWR_STALE_SEC:
            payload = json.loads(row[1]) if row[1] else None
            ctx = json.loads(row[2]) if row[2] else None
            if _swr_class_ok(payload) and payload.get("ok"):
                ent = {"ts": float(row[0] or 0), "payload": payload, "ctx": ctx}
                _swr_mem_put(key, ent)
                return ent
    except Exception:
        pass
    # [2026.12.31.18] .64 — 로컬 SQLite·메모리가 비었으면(재배포·재기동) 장기 캐시의 영구 SWR 을 본다
    try:
        ent = _swr_lc_read(q, lazy)
    except Exception:
        ent = None
    if ent and (now - float(ent.get("ts") or 0)) <= _LOOKUP_SWR_STALE_SEC:
        _swr_mem_put(key, ent)
        return ent
    if ent:
        # 7일(stale) 넘은 영구 SWR 항목은 정리한다(자리만 차지하지 않게).
        try:
            _dk = _lc_key("swr", _swr_lc_store_key(q, lazy))
            _lc_store_delete_many([_dk])
            _lc_registry().pop(_dk, None)
            _LC_L1.pop(_dk, None)
        except Exception:
            pass
    return None


PARTIAL_BLOCKED_MSG = "실거래 비교사례 일부가 지연되어 추정시세를 보류했어요. [다시 조회]를 눌러 주세요."


def _partial_blocked_valuation(sources=None):
    """[2026.12.29.8] 외부 실거래 타임아웃으로 비교사례가 빠진 경우 — 불완전한 추정시세 숫자를 내리지 않는다.
    프론트(map.js)는 partial_blocked 를 받으면 추정시세 대신 '보류 + 다시 조회' 안내 카드를 보여 준다."""
    src = [str(x) for x in (sources or []) if str(x)]
    return {
        "ok": False,
        "partial_blocked": True,
        "partial_sources": src,
        "reason": PARTIAL_BLOCKED_MSG,
        "badge": "산정 보류",
        "warnings": [],
        "est_total": 0,
    }


def _swr_put(q, lazy, payload, ctx=None):
    if not isinstance(payload, dict) or not payload.get("ok"):
        return
    # [2027.01.01.17] .83 1번 — 저장하는 모든 조회 payload 에 현재 분류 규칙 버전을 찍는다(옛 버전 응답은 _swr_get 이 미스로 본다)
    if "classifier_version" not in payload:
        payload = dict(payload); payload["classifier_version"] = CLASSIFIER_VERSION
    # [2026.12.29.8] 외부 실거래 호출이 타임아웃으로 빠진 불완전 응답은 12시간 신선 캐시에 저장하지 않는다
    #   — 잠깐 느렸다는 이유로 빠진 소스의 추정시세·배수가 캐시에 눌러앉지 않도록 (다시 조회하면 정상 응답을 캐시)
    if payload.get("partial_blocked") or payload.get("live_partial"):
        try:
            app.logger.info("[lookup_swr] partial 응답 캐시 skip q=%s lazy=%s sources=%s",
                            q, lazy, json.dumps(payload.get("partial_sources") or [], ensure_ascii=False))
        except Exception:
            pass
        return
    key = _swr_key(q, lazy)
    now = time.time()
    ent = {"ts": now, "payload": payload, "ctx": ctx}
    _swr_mem_put(key, ent)
    try:
        conn = _swr_db()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO swr (key, ts, payload, ctx) VALUES (?, ?, ?, ?)",
                (key, now, json.dumps(payload, ensure_ascii=False), (json.dumps(ctx, ensure_ascii=False) if ctx is not None else None)),
            )
            conn.commit()
        finally:
            conn.close()
    except Exception:
        pass
    # [2026.12.31.18] .64 — 장기 캐시(parcel_long_cache · Supabase → app_settings 폴백)에 영구 저장한다.
    #   재배포·재기동으로 로컬 SQLite 가 비어도 12시간 신선 캐시가 살아 있고, refresh=1(↻)도 이 항목을 덮어쓴다.
    #   실패(크기 초과·저장소 오류)해도 위 로컬 SQLite 캐시는 그대로 유지된다(안전 폴백).
    try:
        lc_res = _lc_put("swr", _swr_lc_store_key(q, lazy), {"ts": now, "payload": payload, "ctx": ctx})
        if not lc_res.get("saved"):
            app.logger.info("[lookup_swr] 장기 캐시 저장 skip q=%s lazy=%s reason=%s sb=%s rb=%s",
                            q, lazy, lc_res.get("reason"), lc_res.get("stored_bytes"), lc_res.get("raw_bytes"))
    except Exception:
        pass
    # [2026.12.31.19] .65 — 한 필지 = 한 항목: 같은 PNU 의 옛 표기 항목(다른 키)을 지우고 새 키를 색인에 올린다.
    try:
        pnu = _swr_payload_pnu(payload)
        if pnu:
            _swr_purge_same_parcel(pnu, lazy, key)
            slot = ("lazy:" if lazy else "full:", pnu)
            idx = _swr_pnu_index()
            idx.setdefault(slot, set()).discard(("s", _lc_swr_key(key)))
            idx.setdefault(slot, set()).add(("k", key))
    except Exception:
        pass


def _swr_restore_ctx(q, ent):
    """SWR 히트 시 lazy 컨텍스트 스냅샷을 메모리 컨텍스트 캐시에 복원한다(탭 지연 조회용)."""
    if not ent:
        return
    ctx = ent.get("ctx")
    if isinstance(ctx, dict) and ctx:
        try:
            ctx2 = dict(ctx)
            ctx2["computed"] = {}
            _lazy_ctx_store(ctx2.get("q") or q, ctx2)
        except Exception:
            pass


def _swr_ctx_snapshot(q, payload, lazy):
    if not lazy or not isinstance(payload, dict):
        return None
    pnu = str(payload.get("store_pnu") or ((payload.get("place") or {}).get("pnu") or "") or "").strip()
    ctx = _lazy_ctx_get(pnu if len(pnu) == 19 else "", q)
    if ctx is None:
        ctx = _lazy_ctx_get("", q)
    if ctx is None:
        return None
    try:
        out = dict(ctx)
        out.pop("computed", None)
        json.dumps(out, ensure_ascii=False)
        return out
    except Exception:
        return None


def _attach_bldg_std(payload):
    """[2027.01.02.8] .95 2번 — 조회 응답에 건물 기준시가(시가표준액 참고) 추정(`bldg_std`)을 붙인다.
    계산은 bldg_std_price 단일 출처(신축·새 조회와 예전 SWR 캐시 응답이 같은 값을 내도록 응답 직전에 한 번 계산).
    건물이 없으면(나대지) None → 화면은 섹션을 만들지 않고, 공동주택 등은 applicable=False 안내를 보여 준다."""
    if not isinstance(payload, dict):
        return payload
    try:
        land = payload.get("land") if isinstance(payload.get("land"), dict) else {}
        payload["bldg_std"] = bldg_std_price.estimate(payload.get("building"), land.get("official_won"), payload.get("prop_kind") or "")
    except Exception as _eBS0:
        try:
            app.logger.info("[bldg_std] estimate failed: %s", str(_eBS0)[:200])
        except Exception:
            pass
        payload["bldg_std"] = None
    return payload


def _swr_annotate(payload, ent):
    age = max(0.0, time.time() - float((ent or {}).get("ts") or 0))
    out = dict(payload or {})
    out["_swr"] = {"hit": True, "age_sec": round(age, 2), "fresh": age <= _LOOKUP_SWR_FRESH_SEC, "fresh_sec": _LOOKUP_SWR_FRESH_SEC}
    # [2027.01.02.8] .95 2번 — 예전 SWR 캐시 응답에도 건물 기준시가를 같은 계산으로 붙인다(없을 때만)
    if "bldg_std" not in out:
        _attach_bldg_std(out)
    # [2026.12.31.2] .48 — 캐시 히트 응답임을 timings_ms 에도 표시(원래 계산했던 구간 ms 는 그대로 보존)
    _tm = payload.get("timings_ms") if isinstance(payload, dict) else None
    if isinstance(_tm, dict):
        _tm2 = dict(_tm)
        _tm2["swr_hit"] = True
        _tm2["swr_age_ms"] = int(round(age * 1000))
        out["timings_ms"] = _tm2
    return out


def _swr_refresh_async(q, host_url, lazy):
    """stale 캐시를 돌려준 뒤, 백그라운드 스레드에서 조용히 최신 데이터로 갱신한다(요청당 1개).
    [2026.12.31.18] .64 — 이 스레드의 _FORCE_REFRESH 도 'SWR 최종 결과만 다시 계산'이라는 같은 의미다
    (사실 자료 캐시는 재사용 → 빠르고 값이 흔들리지 않는다)."""
    key = _swr_key(q, lazy)
    with _LOOKUP_SWR_LOCK:
        if key in _LOOKUP_SWR_REFRESHING:
            return
        _LOOKUP_SWR_REFRESHING.add(key)

    def _run():
        try:
            token = _FORCE_REFRESH.set(True)
            try:
                payload = None
                for kind, data in _lookup_pipeline(q, host_url, lazy=lazy):
                    if kind == "done":
                        payload = data
            finally:
                _FORCE_REFRESH.reset(token)
            if payload:
                _swr_put(q, lazy, payload, _swr_ctx_snapshot(q, payload, lazy))
        except Exception as e:  # noqa: BLE001
            try:
                app.logger.info("[lookup_swr] 백그라운드 갱신 실패 q=%s %s", q, str(e)[:100])
            except Exception:
                pass
        finally:
            with _LOOKUP_SWR_LOCK:
                _LOOKUP_SWR_REFRESHING.discard(key)

    try:
        threading.Thread(target=_run, daemon=True, name="lookup-swr-refresh").start()
    except Exception:
        with _LOOKUP_SWR_LOCK:
            _LOOKUP_SWR_REFRESHING.discard(key)


@app.get("/api/lookup")
def lookup():
    """[2026.12.27.8] ↻ 새로고침 — refresh=1(또는 true)이면 이번 요청만 '최종 조회 결과(SWR)' 캐시를 건너뛰고
    조회 파이프라인을 다시 계산해 SWR을 갱신한다. 사실 자료 캐시(토지이음·건축물대장·공시지가·주변거래 버킷)는
    그대로 재사용한다([2026.12.31.18] .64). contextvars 플래그는 finally 에서 반드시 복구한다.
    [2026.12.28.4] lazy=1 이면 /map 첫 조회용 경량 응답(추정시세 탭 필수 최소만, 나머지 탭은 /api/parcel_tab)."""
    refresh_arg = str(request.args.get("refresh") or "").strip().lower()
    if refresh_arg not in ("1", "true", "yes", "on"):
        return _lookup_impl()
    token = _FORCE_REFRESH.set(True)
    try:
        return _lookup_impl()
    finally:
        _FORCE_REFRESH.reset(token)


def _lookup_impl():
    q = (request.args.get("q") or "").strip()
    lazy = _arg_truthy(request.args.get("lazy"))
    if not q:
        return jsonify(ok=False, error="지번이나 주소를 입력해 주세요."), 400
    # [2026.12.29.6] SWR 캐시 — refresh=1 이 아니면 신선/stale 캐시를 먼저 본다(외부 호출 0)
    if not _is_force_refresh():
        ent = _swr_get(q, lazy)
        if ent:
            if lazy:
                _swr_restore_ctx(q, ent)
            age = time.time() - float(ent.get("ts") or 0)
            if age > _LOOKUP_SWR_FRESH_SEC:
                _swr_refresh_async(q, request.host_url, lazy)
            return jsonify(_swr_annotate(ent["payload"], ent))
    payload = None
    for kind, data in _lookup_pipeline(q, request.host_url, lazy=lazy):
        if kind == "done":
            payload = data
        elif kind == "error":
            status = int(data.get("_status") or 400)
            body = {k: v for k, v in data.items() if k != "_status"}
            return jsonify(body), status
    if payload is None:
        return jsonify(ok=False, error="조회 결과를 만들지 못했습니다."), 500
    try:
        _swr_put(q, lazy, payload, _swr_ctx_snapshot(q, payload, lazy))
    except Exception:
        pass
    return jsonify(payload)


def _sse_event(event, data):
    """[2026.12.27.11] text/event-stream 한 프레임."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.get("/api/lookup_stream")
def lookup_stream():
    """[2026.12.27.11] 실제 조회 단계별 SSE 진행 스트림.
    ① 좌표 · 필지 경계 → ② 토지 · 건축물대장 → ③ 실거래 · 비교사례 → ④ 추정시세 정리(완료 payload).
    각 단계가 끝날 때마다 실제 소요 시간(sec 구간 · total_sec 누적)을 보낸다.
    refresh=1 이면 /api/lookup 과 같은 SWR 우회(사실 자료 캐시는 재사용). error 이벤트는 {"ok": false, "error": ..., "status": ...}."""
    q = (request.args.get("q") or "").strip()
    refresh_arg = str(request.args.get("refresh") or "").strip().lower()
    refresh = refresh_arg in ("1", "true", "yes", "on")
    lazy = _arg_truthy(request.args.get("lazy"))
    host_url = request.host_url

    def generate():
        token = _FORCE_REFRESH.set(True) if refresh else None
        try:
            if not q:
                yield _sse_event("error", {"ok": False, "error": "지번이나 주소를 입력해 주세요.", "status": 400})
                return
            # [2026.12.29.6] SWR 캐시 — 신선하면 즉시 done(0.1~0.3초), 오래됐으면 즉시 done + 백그라운드 갱신
            if not refresh:
                ent = _swr_get(q, lazy)
                if ent:
                    if lazy:
                        _swr_restore_ctx(q, ent)
                    age = time.time() - float(ent.get("ts") or 0)
                    if age > _LOOKUP_SWR_FRESH_SEC:
                        _swr_refresh_async(q, host_url, lazy)
                    yield _sse_event("done", _swr_annotate(ent["payload"], ent))
                    return
            try:
                gen = _lookup_pipeline(q, host_url, lazy=lazy)
                while True:
                    try:
                        ev = next(gen)
                    except StopIteration:
                        break
                    kind = ev[0]
                    data = ev[1]
                    if kind == "step":
                        yield _sse_event("step", data)
                    elif kind == "done":
                        try:
                            _swr_put(q, lazy, data, _swr_ctx_snapshot(q, data, lazy))
                        except Exception:
                            pass
                        yield _sse_event("done", data)
                    elif kind == "error":
                        status = int(data.get("_status") or 400)
                        yield _sse_event("error", {**{k: v for k, v in data.items() if k != "_status"}, "status": status})
            except Exception as e:  # 단계 도중 예외 → 클라이언트는 일반 /api/lookup 으로 폴백
                yield _sse_event("error", {"ok": False, "error": f"스트림 조회 오류: {str(e)[:160]}", "status": 500, "fallback": True})
        finally:
            if token is not None:
                _FORCE_REFRESH.reset(token)

    resp = Response(stream_with_context(generate()), mimetype="text/event-stream")
    resp.headers["Cache-Control"] = "no-cache, no-transform"
    resp.headers["X-Accel-Buffering"] = "no"
    resp.headers["Connection"] = "keep-alive"
    return resp


def _lookup_pipeline(q, host_url="", lazy=False):
    """[2026.12.27.11] /api/lookup(JSON) 과 /api/lookup_stream(SSE) 이 함께 쓰는 4단계 조회 파이프라인.
    yield ("step", {step,label,detail,sec,total_sec,...}) · ("done", payload) · ("error", {ok:False,error,_status}).
    단계: ① 좌표·필지 경계 → ② 토지·건축물대장 → ③ 실거래·비교사례 → ④ 추정시세 정리.
    [2026.12.28.4] lazy=True — /map 첫 조회용 경량 모드. 추정시세 탭에 꼭 필요한 것(좌표·필지 경계·주소·PNU·
    prop_kind·hasBuilding·토지 기본(지목·면적·용도지역·공시지가·추이)·건축물대장·실거래/유사거래·추정시세)만
    가져오고, 토지소유정보·건축 이력·전유부·상가 시세·적정 시세·직방 매물·전·월세 보강은 탭을 열 때
    /api/parcel_tab 으로 지연 조회한다. 기본(lazy=False)은 기존과 100% 동일하다."""
    t_all = time.time()
    # [2026.12.29.6] 단계별·외부 호출별 실제 ms 타이밍(병목 식별용 로그)
    _tmarks = {"step1_ms": 0, "step2_ms": 0, "step3_ms": 0, "step4_ms": 0}
    _sub_t = {}
    # [2026.12.31.5] .51 — 11번: 장기 캐시 적중 카운터 스냅샷(price_cache_hit 판정용)
    _lc_h0 = _lc_hits_snapshot()

    # ── ① 좌표 · 필지 경계 ─────────────────────────────────────────────
    t0 = time.time()
    _pnu_ckey = _normalize_lookup_query(q) or str(q or "").strip()
    _pnu_hit_flag = False
    _pnu_cached = _lc_get("pnu", _pnu_ckey) if _pnu_ckey else None
    if (isinstance(_pnu_cached, dict) and isinstance(_pnu_cached.get("found"), dict)
            and _pnu_cached.get("polygons") and _pnu_cached["found"].get("lat") is not None
            and len(str(_pnu_cached["found"].get("pnu") or "")) == 19):
        # [2026.12.31.5] .51 — 좌표·필지경계 30일 장기 캐시 적중(지오코딩·VWorld 필지경계 호출 0회)
        found = dict(_pnu_cached["found"])
        places = [found] + [dict(p) for p in (_pnu_cached.get("places") or []) if isinstance(p, dict)]
        polygons = _pnu_cached.get("polygons") or []
        _pnu_hit_flag = True
    else:
        places = run_maps_lookup(q)
        if not places:
            yield ("error", {"ok": False, "error": "해당 주소의 좌표를 찾지 못했습니다.", "_status": 404})
            return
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
        # 필지 경계(VWorld 연속지적도) — quick_parcel 과 같은 헬퍼(조회 파이프라인은 폴리곤까지 기다릴 예산 6초)
        vw = _vworld_parcel_at(found.get("lat"), found.get("lng"), host_url, timeout=PARCEL_POLY_TIMEOUT_SEC) if found.get("lat") is not None else {}
        polygons = vw.get("polygons") or []
        if not found.get("pnu") and vw.get("pnu"):
            found["pnu"] = vw["pnu"]
        # [2026.12.28.2] 주소 지번과 지오코딩 PNU 불일치 보정 — 범어동 665-3 조회에 이웃 678-3(학교) PNU가 내려와
        #   다른 필지 건축물대장·토지이음이 붙던 문제. 주소 글자(지번·산 여부)를 기준으로 번지만 바로잡는다.
        _addr_jb0 = extract_jibun(found.get("address") or "") or extract_jibun(q)
        _addr_san0 = _is_san_jibun_text(found.get("address") or "") or _is_san_jibun_text(q)
        found["pnu"] = _reconcile_pnu_with_jibun(found.get("pnu") or "", _addr_jb0, _addr_san0)
        # [2026.12.31.5] .51 — 완전한 결과(좌표·필지경계·PNU 19자리)만 30일 장기 캐시에 저장(실패·부분 응답 미저장)
        if (found.get("lat") is not None and found.get("lng") is not None and polygons
                and isinstance(found.get("pnu"), str) and len(found["pnu"]) == 19 and found["pnu"].isdigit()):
            _lc_put("pnu", _pnu_ckey, {"found": found, "places": places, "polygons": polygons})
    # [2026.12.28.2] 주소 지번과 지오코딩 PNU 불일치 보정 — 범어동 665-3 조회에 이웃 678-3(학교) PNU가 내려와
    #   다른 필지 건축물대장·토지이음이 붙던 문제. 주소 글자(지번·산 여부)를 기준으로 번지만 바로잡는다.
    addr_jb = extract_jibun(found.get("address") or "") or extract_jibun(q)
    addr_san = _is_san_jibun_text(found.get("address") or "") or _is_san_jibun_text(q)
    found["pnu"] = _reconcile_pnu_with_jibun(found.get("pnu") or "", addr_jb, addr_san)
    yield ("step", {
        "step": 1, "label": "① 좌표 · 필지 경계", "detail": "지오코딩 · 필지 경계 확인",
        "address": found.get("address") or q, "jibun": extract_jibun(found.get("address") or "") or extract_jibun(q),
        "lat": found.get("lat"), "lng": found.get("lng"), "pnu": found.get("pnu") or "",
        "polygons": polygons,
        "sec": round(time.time() - t0, 1), "total_sec": round(time.time() - t_all, 1),
    })
    _tmarks["step1_ms"] = int(round((time.time() - t0) * 1000))

    # ── ② 토지 · 건축물대장 ───────────────────────────────────────────
    t0 = time.time()
    store_pnu = ""
    floors = []
    floor_source = ""
    floor_fetched = ""
    floor_data = None
    fintate_detail = None
    cm_bld = None
    building = None
    building_source = ""
    building_source_note = ""
    land_ownership = None
    road_ownership = None
    store_data = None
    danji_items = None
    danji_tried = False
    aug = None
    _p2_pool = None
    _f_ftd = None
    _early_aug = None

    if lazy:
        # [2026.12.31.2] .48 — 첫 조회(lazy=1) 실측 병목 제거
        #   기존: 토지이음(eum) → 핀테이트 건축물대장 → 콘마켓 건축물 → 실거래(병렬 3.5초 상한)를 차례로 대기(실측 9.5~11초)
        #   변경: ① 건축물대장(로컬 색인 → 핀테이트 → 콘마켓)을 토지이음과 동시에 출발
        #         ② 건축물대장으로 유형이 확정되면 토지이음을 기다리지 않고 실거래 외부 호출을 먼저 출발
        #   (데이터·표시 규칙·부분 실패 시 보류 원칙은 기존과 동일)
        _tb = time.time()
        building = find_building(q, found["address"])
        _sub_t["building_ms"] = int(round((time.time() - _tb) * 1000))
        pnu_pre = (found.get("pnu") or "") or pnu_from_query(found.get("address") or "") or pnu_from_query(q) or ""
        _p2_pool = ThreadPoolExecutor(max_workers=3)
        _te = time.time()
        _f_eum = _p2_pool.submit(
            fetch_eum_land, found["address"], q,
            bcode_hint=((found.get("pnu") or "")[:10] if len(found.get("pnu") or "") == 19 else ""),
            stats=_sub_t,
        )
        if not building and len(pnu_pre) == 19 and pnu_pre.isdigit():
            _f_ftd = _p2_pool.submit(_fintate_parcel_detail, pnu_pre)

        def _resolve_fintate_building(_det, _pnu):
            nonlocal building, fintate_detail, building_source, building_source_note
            fintate_detail = _det
            if _det is None:
                return
            fb = _fintate_building_to_fields(_det, _pnu, q, found.get("address") or "")
            if fb:
                # [2026.12.28.2] 안전장치: 건물 지번이 이 필지 지번과 다르면 붙이지 않는다(이웃 필지 건물 오매칭 방지).
                _fb_jb = extract_jibun(fb.get("plat_plc") or "")
                if addr_jb and _fb_jb and (_fb_jb != addr_jb or _is_san_jibun_text(fb.get("plat_plc") or "") != addr_san):
                    fb = None
            if fb:
                building = fb
                building_source = FINTATE_BUILDING_SOURCE
                building_source_note = _fintate_building_note(_det)

        _f_cm = None
        if _f_ftd is not None:
            _tfd = time.time()
            try:
                _det = _f_ftd.result(timeout=4.0)
            except Exception:
                _det = None
            _sub_t["fintate_detail_ms"] = int(round((time.time() - _tfd) * 1000))
            _resolve_fintate_building(_det, pnu_pre)
            if _det is None and not building:
                # 3순위: 콘마켓 요약(핀테이트 응답 실패·제한 시에만) — 토지이음과 동시에 출발
                _f_cm = _p2_pool.submit(_cm_current_building, pnu_pre)
        if _f_cm is not None:
            try:
                cm_bld = _f_cm.result(timeout=4.0)
            except Exception:
                cm_bld = None
            if cm_bld:
                building = _cm_building_to_fields(cm_bld, pnu_pre, q, found.get("address") or "")
                building_source = CM_BUILDING_SOURCE
                building_source_note = CM_BUILDING_NOTE

        # [2026.12.31.6] .52 5번 — 건축물대장(총괄표제부·표제부·콘마켓)이 비어 나대지로 보이면 VWorld 건물통합정보로 한 번 더 확인
        building, _vw_attached = _attach_vworld_building_if_vacant(
            building, found.get("lat"), found.get("lng"), host_url, q, found.get("address") or ""
        )
        if _vw_attached:
            building_source = building.get("source") or VWORLD_BUILDING_SOURCE
            building_source_note = VWORLD_BUILDING_NOTE
        else:
            building_source_note = building_source_note or ""

        umd = extract_umd(found["address"]) or extract_umd(q) or (extract_umd(building.get("plat_plc") or "") if building else "") or "사직동"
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

        # 층별현황(로컬 → 핀테이트 → 콘마켓) — 이미 손에 있는 데이터라 지연 없음
        floor_data = _floor_payload()
        floors = floors_for_pnu(pnu_pre) if len(pnu_pre) == 19 else []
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

        # 건축물대장으로 유형이 확정되면(또는 나대지+핀테이트 공적자료로 토지가 확실하면) 토지이음 응답을 기다리지 않고
        # 실거래 외부 호출(핀테이트 필지거래·주변거래·콘마켓 유사거래)을 먼저 출발시킨다.
        # 아파트는 직방 단지 목록(_zigbang_on_danjis)이 먼저 필요해 기존 순서를 유지한다.
        # [2026.12.31.4] .50 — '공동주택' 주용도 건물(연립·다세대·오피스텔)이 '아파트'로 분류돼 조기 출발이 막히던
        #   문제 수정: 이미 손에 있는 층별현황으로 유형을 먼저 세분해 두고(추가 네트워크 호출 없음),
        #   아파트가 아니면 즉시 실거래 보강을 토지이음과 동시에 출발시킨다. 실제 아파트는 기존 순서 유지.
        _early_kind = prop_kind
        if prop_kind:
            try:
                _rk, _rb = _refine_prop_kind_by_floors(
                    prop_kind, building, pnu_pre, floors=floors, detail=None, detail_checked=True,
                )
                if _rk:
                    _early_kind = _rk
            except Exception:
                _early_kind = prop_kind
        _pk_early = _early_kind
        _pk_guessed = False
        if not _pk_early and _is_vacant_land_building(building) and fintate_detail is not None:
            _fl = fintate_detail.get("land") or {}
            if any(_fl.get(k) not in (None, "", 0) for k in ("jimok", "area", "zone1", "officialPrice")):
                _pk_early = "토지"
                _pk_guessed = True
        if _pk_early and _pk_early != "아파트" and len(pnu_pre) == 19 and pnu_pre.isdigit():
            _ctx_aug = ctx
            if _pk_guessed:
                _tm = dict(ctx.get("trades_meta") or {})
                _tm["prop_kind"] = _pk_early
                _ctx_aug = dict(ctx)
                _ctx_aug["prop_kind"] = _pk_early
                _ctx_aug["trades_meta"] = _tm
            _cv = contextvars.copy_context()
            _early_aug = {
                "started": time.time(), "guessed": _pk_guessed, "ctx_prop_kind": prop_kind, "kind": _pk_early,
                "fut": _p2_pool.submit(
                    _cv.run, augment_with_live_trades, _ctx_aug, pnu_pre, found["lat"], found["lng"],
                    land=None, umd=umd, hint_kind="", danji_items=[], building=building, floors=floors,
                    include_rent_similar=False, fintate_detail=fintate_detail,
                    fintate_detail_checked=(_f_ftd is not None),
                ),
            }
            _sub_t["aug_early"] = 1
            _sub_t["aug_early_kind"] = _pk_early
            _sub_t["aug_early_refined"] = 1 if _early_kind != prop_kind else 0

        # 토지이음(land) 응답 — 위 건축물대장·실거래 호출과 동시에 진행 중이었다.
        try:
            land = _f_eum.result(timeout=12.0)
        except Exception:
            land = None
        _eum_done_ts = time.time()
        _sub_t["eum_ms"] = int(round((time.time() - _te) * 1000))
        if isinstance(land, dict):
            _apply_zone_law_fallback_limits(land)
        pnu_guess = pnu_pre or ((land or {}).get("pnu") or "")
        # [2026.12.29.10] 토지이음이 빈 응답인 필지 — 좌표·지번으로 확인한 PNU로 핀테이트 공적자료 land를 보완
        land, _land_fb = _fintate_land_backfill(land, pnu_guess)
        if _land_fb:
            _apply_zone_law_fallback_limits(land)
        # PNU를 토지이음 응답에서야 얻은 드문 경우 — 이제 건축물대장(핀테이트 → 콘마켓)·층별현황을 확인한다(기존 순서와 동일).
        # (early aug 는 pnu_pre 가 유효할 때만 출발했으므로 이 경우 _early_aug 는 없다)
        if len(pnu_guess) == 19 and pnu_guess != pnu_pre:
            if building is None and not building_source:
                if fintate_detail is None and len(pnu_guess) == 19:
                    fintate_detail = _fintate_parcel_detail(pnu_guess)
                    _resolve_fintate_building(fintate_detail, pnu_guess)
                if not building and fintate_detail is None and len(pnu_guess) == 19:
                    cm_bld = _cm_current_building(pnu_guess)
                    if cm_bld:
                        building = _cm_building_to_fields(cm_bld, pnu_guess, q, found.get("address") or "")
                        building_source = CM_BUILDING_SOURCE
                        building_source_note = CM_BUILDING_NOTE
            umd = extract_umd(found["address"]) or extract_umd(q) or (extract_umd(building.get("plat_plc") or "") if building else "") or umd
            if ("경산" in (found["address"] or "")) or ("경산" in q):
                umd = "경산평산동"
            names = [
                (building.get("bld_nm") if building else ""),
                found.get("name") or "",
                (building.get("new_plat_plc") if building else "") or "",
            ]
            ctx = trade_context(umd, jkey, names, building)
            prop_kind = ctx["prop_kind"]
            if not floors:
                floors = floors_for_pnu(pnu_guess) if len(pnu_guess) == 19 else []
                if floors:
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
        store_pnu = pnu_guess
        if isinstance(land, dict):
            land["ownership"] = None
            land["road_ownership"] = None
    else:
        _te = time.time()
        land = fetch_eum_land(found["address"], q, bcode_hint=((found.get("pnu") or "")[:10] if len(found.get("pnu") or "") == 19 else ""), stats=_sub_t)
        _sub_t["eum_ms"] = int(round((time.time() - _te) * 1000))
        if isinstance(land, dict):
            # 토지이음 장애로 조례 상한을 못 받아도 법제처 원문으로 확인한 국토계획법 시행령 기본 상한을 참고값으로 내려준다.
            _apply_zone_law_fallback_limits(land)
        _tb = time.time()
        building = find_building(q, found["address"])
        _sub_t["building_ms"] = int(round((time.time() - _tb) * 1000))
        pnu_guess = (found.get("pnu") or "") or (land or {}).get("pnu") or pnu_from_query(found.get("address") or "") or pnu_from_query(q) or ""
        # [2026.12.29.10] 토지이음이 빈 응답인 필지(운교리 231-5 등) — 좌표·지번으로 확인한 PNU로 핀테이트 공적자료
        #   land(지목·면적·공시지가·용도지역)를 보완하고, 보완된 지목으로 augment_with_live_trades가 유형을 '토지'로 확정한다.
        land, _land_fb = _fintate_land_backfill(land, pnu_guess)
        if _land_fb:
            _apply_zone_law_fallback_limits(land)
        # [2026.12.27.15] 토지소유정보(VWorld getPossessionAttr) — 실패·키누락·timeout에도 조회 전체는 정상 진행
        # [2026.12.28.4] lazy 모드에서는 토지소유정보를 토지 탭을 열 때(/api/parcel_tab?tab=land) 지연 조회한다.
        land_ownership = None
        road_ownership = None
        if (not lazy) and len(pnu_guess) == 19 and pnu_guess.isdigit():
            try:
                land_ownership = _vworld_land_ownership(pnu_guess, host_url, (land or {}).get("jimok") or "")
            except Exception:
                land_ownership = {"available": False, "pnu": pnu_guess, "reason": "error"}
            try:
                road_ownership = _road_owner_note((land or {}).get("jimok") or "", land_ownership)
            except Exception:
                road_ownership = None
        if isinstance(land, dict):
            land["ownership"] = land_ownership
            land["road_ownership"] = road_ownership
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
                    # [2026.12.28.2] 안전장치: 건물 지번이 이 필지 지번과 다르면 붙이지 않는다(이웃 필지 건물 오매칭 방지).
                    _fb_jb = extract_jibun(fb.get("plat_plc") or "")
                    if addr_jb and _fb_jb and (_fb_jb != addr_jb or _is_san_jibun_text(fb.get("plat_plc") or "") != addr_san):
                        fb = None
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
        # [2026.12.31.6] .52 5번 — 대장이 비어 나대지로 보이면 VWorld 건물통합정보로 한 번 더 확인
        building, _vw_attached2 = _attach_vworld_building_if_vacant(
            building, found.get("lat"), found.get("lng"), host_url, q, found.get("address") or ""
        )
        if _vw_attached2:
            building_source = building.get("source") or VWORLD_BUILDING_SOURCE
            building_source_note = VWORLD_BUILDING_NOTE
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

    yield ("step", {
        "step": 2, "label": "② 토지 · 건축물대장", "detail": "공시지가 · 용도지역 · 건축물대장 확인",
        "prop_kind": prop_kind, "jimok": (land or {}).get("jimok") or "", "zone": (land or {}).get("zone") or "",
        "bld_nm": (building or {}).get("bld_nm") or "", "main_purps": (building or {}).get("main_purps") or "",
        "sec": round(time.time() - t0, 1), "total_sec": round(time.time() - t_all, 1),
    })
    _tmarks["step2_ms"] = int(round((time.time() - t0) * 1000))

    # ── ③ 실거래 · 비교사례 ───────────────────────────────────────────────
    t0 = time.time()
    if lazy:
        # [2026.12.28.4] lazy 첫 조회에서는 건물·매물·적정 시세 관련은 탭을 열 때 /api/parcel_tab 으로 가져온다.
        store_data = None
        store_pnu = store_pnu or pnu_guess

        def _ensure_danji_items():
            nonlocal danji_items, danji_tried
            if danji_items is None and not danji_tried:
                danji_tried = True
                _td = time.time()
                try:
                    danji_items = _zigbang_on_danjis(found["lat"], found["lng"]) or []
                except Exception:
                    danji_items = []
                _sub_t["danji_ms"] = _sub_t.get("danji_ms", 0) + int(round((time.time() - _td) * 1000))
            return danji_items

        if _early_aug is not None:
            # ② 단계에서 미리 출발시킨 실거래·비교사례 조회 결과를 기다린다.
            _ta = time.time()
            try:
                aug = _early_aug["fut"].result(timeout=LIVE_CALL_TIMEOUT_SEC + 4.0)
            except Exception:
                aug = None
            _ta_end = time.time()
            _sub_t["aug_wait_ms"] = int(round((_ta_end - _ta) * 1000))
            _sub_t["aug_ms"] = _sub_t["aug_wait_ms"]
            # [2026.12.31.4] .50 — 조기 aug 가 토지이음(eum) 종료 전에 실제로 겹쳐 진행된 벽시계 시간(절감량)
            try:
                _aug_started = float(_early_aug.get("started") or 0)
                if _aug_started and _eum_done_ts:
                    _sub_t["aug_early_overlap_ms"] = int(round(max(0.0, min(_ta_end, _eum_done_ts) - _aug_started) * 1000))
                    _sub_t["aug_early_total_ms"] = int(round(max(0.0, _ta_end - _aug_started) * 1000))
            except Exception:
                pass
            if aug is None:
                # 스레드 실행이 예외로 끝난 드문 경우 — 기존 방식으로 한 번 더 조회
                _ta = time.time()
                aug = augment_with_live_trades(
                    ctx, store_pnu, found["lat"], found["lng"], land=land, umd=umd,
                    danji_items=[], building=building, floors=floors, include_rent_similar=False,
                    fintate_detail=fintate_detail, fintate_detail_checked=(_f_ftd is not None),
                )
                _sub_t["aug_ms"] = int(round((time.time() - _ta) * 1000))
        else:
            # [2026.12.29.6] lazy=1 첫 조회에서는 유형 미확정("")일 때 직방 단지 동기 호출을 건너뛴다(느린 외부 대기 제거)
            # [2026.12.31.4] .50 — 층별 주용도로 세분한 유형(_early_kind) 기준으로 판단해, 연립·다세대로 밝혀진
            #   공동주택 건물에 직방 단지 목록(약 0.6초)을 불필요하게 호출하지 않는다.
            if _early_kind == "아파트":
                _ensure_danji_items()
            _ta = time.time()
            aug = augment_with_live_trades(
                ctx, store_pnu, found["lat"], found["lng"], land=land, umd=umd,
                danji_items=danji_items if danji_items else [], building=building,
                floors=floors, include_rent_similar=False,
                fintate_detail=fintate_detail, fintate_detail_checked=(_f_ftd is not None),
            )
            _sub_t["aug_ms"] = int(round((time.time() - _ta) * 1000))
        if _early_aug is not None and _early_aug.get("guessed") and not _early_aug.get("ctx_prop_kind"):
            # 나대지 토지를 먼저 확정해 출발시킨 경우 — 토지이음 land 응답의 지목에 맞는 근거 문구로 바로잡는다.
            _jimok_l = (land or {}).get("jimok") or ""
            _from_fb = bool((land or {}).get("from_fintate_land"))
            _basis_fix = ""
            if _jimok_l and _jimok_l != "대":
                _basis_fix = (f"핀테이트 공적자료 지목({_jimok_l}) 기준 · 토지이음 백업" if _from_fb else f"토지이음 지목({_jimok_l}) 기준")
            elif _jimok_l == "대" and _is_vacant_land_building(building):
                _basis_fix = "토지이음 지목(대) · 건축물대장 없음(나대지) 기준"
            if _basis_fix:
                try:
                    aug["basis"] = _basis_fix
                    aug["trades_meta"]["basis"] = _basis_fix
                except Exception:
                    pass
        prop_kind = aug["prop_kind"]
        if prop_kind == "아파트" and not danji_items:
            # 이미 시도했으면 _ensure_danji_items 가 다시 호출하지 않는다(같은 조회에서 직방 중복 대기 방지)
            danji_items = _ensure_danji_items()
        stores = []
        # 상가주택(상업·업무 + 층별 주거·상가 혼합) 판별 — 추정시세 건물값 분리 계산·보조 배지에 사용
        shop_house = _shop_house_info(prop_kind, building, floors)
        exclusive_parts = None
        dong_data = None
        listings, listing_meta = None, None
        apt_commercial = None
        floor_rent = None
        building_history = None
        try:
            if _p2_pool is not None:
                _p2_pool.shutdown(wait=False)
        except Exception:
            pass
    else:
        # [2026.12.28.7] lazy=1 첫 조회 응답에는 상가 목록(stores=[])을 쓰지 않으므로 _store_payload 를 아예 읽지 않는다.
        store_data = None if lazy else _store_payload()
        store_pnu = pnu_guess

        # [2026.12.28.7] 직방 주변 단지 목록은 이 조회에서 최대 1번만 외부 호출한다(유형이 뒤늦게 아파트로 바뀌어도 중복 대기 없음).
        danji_items = None
        danji_tried = False

        def _ensure_danji_items():
            nonlocal danji_items, danji_tried
            if danji_items is None and not danji_tried:
                danji_tried = True
                _td = time.time()
                try:
                    danji_items = _zigbang_on_danjis(found["lat"], found["lng"]) or []
                except Exception:
                    danji_items = []
                _sub_t["danji_ms"] = _sub_t.get("danji_ms", 0) + int(round((time.time() - _td) * 1000))
            return danji_items

        # [2026.12.29.6] lazy=1 첫 조회에서는 유형 미확정("")일 때 직방 단지 동기 호출을 건너뛴다(느린 외부 대기 제거)
        if prop_kind == "아파트" or (prop_kind == "" and not lazy):
            _ensure_danji_items()
        # [2026.12.28.2] 층별현황을 유형 세분(prop_kind) 전에 준비해 augment_with_live_trades에 넘긴다
        #   (기존에는 중복 제거된 floor_uses로만 셈해 오피스텔·연립 세분을 놓쳤다).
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
        _ta = time.time()
        aug = augment_with_live_trades(
            ctx, store_pnu, found["lat"], found["lng"], land=land, umd=umd,
            danji_items=danji_items if danji_items else [], building=building,
            floors=floors, include_rent_similar=not lazy,
        )
        _sub_t["aug_ms"] = int(round((time.time() - _ta) * 1000))
        prop_kind = aug["prop_kind"]
        if (prop_kind == "아파트" or (prop_kind == "" and not lazy)) and not danji_items:
            # 이미 시도했으면 _ensure_danji_items 가 다시 호출하지 않는다(같은 조회에서 직방 중복 대기 방지)
            danji_items = _ensure_danji_items()
        # [2026.12.28.4] lazy 첫 조회에서는 건물·매물·적정 시세 관련은 탭을 열 때 /api/parcel_tab 으로 가져온다.
        stores = [] if lazy else (stores_for_pnu(store_pnu) if len(store_pnu) == 19 else [])
        # 상가주택(상업·업무 + 층별 주거·상가 혼합) 판별 — 추정시세 건물값 분리 계산·보조 배지에 사용
        shop_house = _shop_house_info(prop_kind, building, floors)
        # 공동주택 전유부(호실별 전용·공용면적) — 건설물대장 전유공용면적 API, 7일 캐시, 실패 시 자동 폴백
        exclusive_parts = None
        dong_data = None
        if (not lazy) and prop_kind in ("아파트", "연립·다세대", "오피스텔") and len(store_pnu) == 19:
            try:
                exclusive_parts = _exclusive_parts_info(store_pnu)
            except Exception:
                exclusive_parts = None
            try:
                dong_data = _dong_data(store_pnu)
            except Exception:
                dong_data = None
        if lazy:
            listings, listing_meta = None, None
        else:
            listings, listing_meta = build_listings(
                found["lat"], found["lng"], prop_kind, jkey, building, danji_items or [], umd, danji=aug.get("danji"),
                target_pnu=store_pnu, floors=floors, shop_house=shop_house,
            )
        # 아파트 단지 필지에 상가 정보(입점 업체·대장 상가 층·주변 상가 매물)가 있으면 분리 표시용으로 함께 내려보낸다.
        apt_commercial = None
        if (not lazy) and prop_kind == "아파트":
            try:
                apt_commercial = _apt_commercial_info(found["lat"], found["lng"], stores, floors, pnu=store_pnu, umd=umd)
            except Exception:
                apt_commercial = None
        floor_rent = None if lazy else compute_floor_rent(found["lat"], found["lng"], prop_kind, floors=floors, building=building)
        building_history = None
        if (not lazy) and len(store_pnu) == 19:
            try:
                building_history = _permit_history_cached(store_pnu)
            except Exception:
                building_history = None

    yield ("step", {
        "step": 3, "label": "③ 실거래 · 비교사례", "detail": "실거래 · 유사거래 집계",
        "prop_kind": prop_kind,
        "trades": len(aug.get("exact_trades") or []), "similar": len(aug.get("similar_trades") or []),
        "listings": len(listings or []),
        "sec": round(time.time() - t0, 1), "total_sec": round(time.time() - t_all, 1),
    })
    _tmarks["step3_ms"] = int(round((time.time() - t0) * 1000))

    # ── ④ 추정시세 정리 (완료 payload) ─────────────────────────────────
    t0 = time.time()
    # [2026.12.29.8] 타임아웃으로 필수 비교사례가 빠진 부분 응답이면 추정시세를 정상 표시하지 않는다(보류 카드 · SWR 미저장)
    _partial_blocked = bool(aug.get("live_partial"))
    _partial_sources = list(aug.get("live_partial_sources") or [])
    _valuation_skipped_partial = False
    if _partial_blocked:
        # [2026.12.31.2] .48 — 어차피 보류 카드로 대체할 추정시세(외부 비교사례 조회 포함)는 계산하지 않는다(실측 2.5~4.8초 절약).
        valuation = _partial_blocked_valuation(_partial_sources)
        _valuation_skipped_partial = True
    else:
        valuation = compute_valuation(
            found, land, building, prop_kind, aug["exact_trades"], aug["similar_trades"],
            cm_rows=aug.get("cm_rows"), target_pnu=store_pnu, floors=floors, shop_house=shop_house,
            apt_full_trades=aug.get("apt_full_trades"), apt_area_types=aug.get("apt_area_types"),
            val_excluded_cancelled=aug.get("ft_cancelled_count") or 0,
            comp_radius_m=aug.get("nearby_radius_m") or FINTATE_NEARBY_RADIUS_M,
        )
        # [2026.12.31.18] .64 — 계산 도중 사실 자료 조회 실패(작업2 보류 가드)로 확정할 수 없으면 응답을 보류로 바꾼다(SWR 미저장).
        if isinstance(valuation, dict) and valuation.get("partial_blocked"):
            _partial_blocked = True
            _partial_sources = list(valuation.get("partial_sources") or []) or ["valuation"]
            _valuation_skipped_partial = True
    rent_market = None
    if not lazy:
        rent_market = compute_rent_market(
            found["lat"], found["lng"], prop_kind,
            target_area=(valuation or {}).get("target_area") or 0,
            sale_est=(valuation or {}).get("est_total") or 0,
            building=building, umd=umd,
            rent_trades=aug.get("rent_trades") or [],
            danji_id=aug.get("danji_id"),
            similar_trades=aug.get("similar_trades") or [],
        )
    feasibility_excluded = None
    try:
        feasibility_excluded = _feasibility_exclusion(prop_kind, building, land)
    except Exception:
        feasibility_excluded = None
    # [2026.12.31.9] .55 2번 — 건축물대장 dict 에 주차대수·세대수 키 폴백(total_parking_cnt·parking·total_house_cnt 등)을 채워 내려준다
    if isinstance(building, dict):
        _bpi0 = _building_parking_info(building)
        if not int(building.get("parking_cnt") or 0) and _bpi0["parking_cnt"]:
            building["parking_cnt"] = _bpi0["parking_cnt"]
        if not int(building.get("hhld_cnt") or 0) and _bpi0["hhld_cnt"]:
            building["hhld_cnt"] = _bpi0["hhld_cnt"]
    payload = {
        "ok": True,
        "place": found,
        "places": places,
        "land": land,
        "land_ownership": land_ownership,
        "road_ownership": road_ownership,
        "building": building,
        "building_history": building_history,
        "building_source": building_source,
        "building_source_note": building_source_note,
        "prop_kind": prop_kind,
        "prop_kind_basis": (aug.get("trades_meta") or {}).get("basis") or "",
        "exact_trades": aug["exact_trades"],
        "nearby_trades": aug["nearby_trades"],
        "similar_trades": _similar_display_trades(prop_kind, aug["similar_trades"], found.get("lat"), found.get("lng")),
        "trades_meta": aug["trades_meta"],
        "similar_meta": aug["similar_meta"],
        "listings": listings,
        "listing_meta": listing_meta,
        "valuation": valuation,
        "shop_house": shop_house,
        "exclusive_parts": exclusive_parts,
        "dong_data": dong_data,
        "apt_commercial": apt_commercial,
        "stores": stores,
        "store_pnu": store_pnu,
        "store_stdr_ym": (store_data or {}).get("stdrYm"),
        "store_source": (store_data or {}).get("source") or "소상공인시장진흥공단 상가(상권)정보",
        "floors": floors,
        "floor_pnu": store_pnu,
        "floor_fetched": floor_fetched,
        "floor_source": floor_source,
        "floor_rent": floor_rent,
        "rent_market": rent_market,
        "feasibility_excluded": feasibility_excluded,
        "has_public_api_key": True,
        "polygons": polygons,
        "partial_blocked": bool(_partial_blocked),
        "partial_sources": _partial_sources,
        "classifier_version": CLASSIFIER_VERSION,
    }
    # [2027.01.02.8] .95 2번 — 건물 기준시가(시가표준액 참고) 현재값 + 연도별 추이(국세청 고시식 · 지자체 가감산 제외)
    payload = _attach_bldg_std(payload)
    if lazy:
        # [2026.12.28.4] 경량 응답 — 클라이언트는 pending_tabs 의 탭이 열릴 때 /api/parcel_tab 으로 지연 로드한다.
        pending_tabs = _pending_tabs_for_lazy(prop_kind)
        payload["lazy"] = True
        payload["pending_tabs"] = pending_tabs
        _lazy_ctx_store(q, {
            "q": q, "found": found, "land": land, "building": building, "floors": floors,
            "floor_source": floor_source, "floor_fetched": floor_fetched, "store_pnu": store_pnu,
            "prop_kind": prop_kind, "umd": umd, "jkey": jkey, "shop_house": shop_house,
            "valuation": valuation, "aug": aug, "danji_items": danji_items,
            "building_source": building_source, "building_source_note": building_source_note,
            "store_data": store_data, "lat": found.get("lat"), "lng": found.get("lng"),
            "partial_blocked": bool(_partial_blocked), "partial_sources": _partial_sources,
        })
    payload["_timing"] = {
        "step4_sec": round(time.time() - t0, 1),
        "total_sec": round(time.time() - t_all, 1),
    }
    _tmarks["step4_ms"] = int(round((time.time() - t0) * 1000))
    try:
        app.logger.info(
            "[lookup_timing] q=%s lazy=%s step1=%dms step2=%dms step3=%dms step4=%dms total=%dms sub=%s live=%s",
            q, lazy, _tmarks["step1_ms"], _tmarks["step2_ms"], _tmarks["step3_ms"], _tmarks["step4_ms"],
            int(round((time.time() - t_all) * 1000)), json.dumps(_sub_t, ensure_ascii=False),
            json.dumps(aug.get("live_timing") or {}, ensure_ascii=False),
        )
    except Exception:
        pass
    payload["_timing"].update({"step1_ms": _tmarks["step1_ms"], "step2_ms": _tmarks["step2_ms"], "step3_ms": _tmarks["step3_ms"], "step4_ms": _tmarks["step4_ms"], "total_ms": int(round((time.time() - t_all) * 1000)), "sub": dict(_sub_t), "live": dict(aug.get("live_timing") or {})})
    # [2026.12.31.4] .50 — 주변 실거래 버킷 캐시 진단값(적중 여부·외부 호출 수·전체 크기/버킷 수)
    _nb_stats = dict(aug.get("nearby_stats") or {}) if isinstance(aug.get("nearby_stats"), dict) else {}
    _nb_global = _nb_global_stats()
    # [2026.12.31.2] .48 — /api/lookup 응답의 가벼운 진단 필드(구간별 실측 ms). 캐시 히트는 _swr_annotate 가 swr_hit=True 를 덧붙인다.
    payload["timings_ms"] = {
        "step1": _tmarks["step1_ms"], "step2": _tmarks["step2_ms"], "step3": _tmarks["step3_ms"], "step4": _tmarks["step4_ms"],
        "total": payload["_timing"]["total_ms"],
        "eum": _sub_t.get("eum_ms"), "building": _sub_t.get("building_ms"),
        "fintate_detail": _sub_t.get("fintate_detail_ms"), "aug": _sub_t.get("aug_ms"),
        "aug_early": _sub_t.get("aug_early", 0),
        "aug_early_kind": _sub_t.get("aug_early_kind", ""),
        "aug_early_refined": int(_sub_t.get("aug_early_refined", 0) or 0),
        "aug_early_overlap_ms": int(_sub_t.get("aug_early_overlap_ms", 0) or 0),
        "aug_early_total_ms": int(_sub_t.get("aug_early_total_ms", 0) or 0),
        "nearby_cache_hit": bool(_nb_stats.get("hit")),
        "nearby_cache_layer": _nb_stats.get("layer") or "",
        "nearby_cache_bucket": _nb_stats.get("key") or "",
        "nearby_cache_ext_calls": int(_nb_stats.get("ext_calls") or 0),
        "nearby_cache_bundles_live": int(_nb_stats.get("bundles_live") or 0),
        "nearby_cache_size_kb": _nb_global.get("size_kb", 0.0),
        "nearby_cache_count": _nb_global.get("count", 0),
        "nearby_cache_core_count": _nb_global.get("core_count", 0),
        # [2026.12.31.5] .51 — 11번: 토지이음·공시지가·좌표/필지경계 30일 장기 캐시 적중 여부
        "eum_cache_hit": bool(_sub_t.get("eum_cache_hit", False)),
        "pnu_cache_hit": bool(_pnu_hit_flag),
        "price_cache_hit": bool(_sub_t.get("price_cache_hit", False) or (_lc_hits_snapshot().get("price", 0) > _lc_h0.get("price", 0))),
        "valuation_skipped_partial": bool(_valuation_skipped_partial),
        "live": dict(aug.get("live_timing") or {}),
    }
    yield ("step", {
        "step": 4, "label": "④ 추정시세 정리", "detail": "비교사례 추정시세 · 지도 반영 완료",
        "prop_kind": prop_kind, "est_total": (valuation or {}).get("est_total") or 0,
        "sec": payload["_timing"]["step4_sec"], "total_sec": payload["_timing"]["total_sec"],
    })
    yield ("done", payload)


# ── [2026.12.28.4] 탭별 지연 로딩(/api/parcel_tab) + 필지별 경량 컨텍스트 캐시 ─────────────────
#   · /map 첫 조회(lazy=1)가 추정시세 탭에 필요한 최소 데이터만 가져오고,
#     나머지 탭(토지·건물·실거래·유사거래·매물·행위제한)은 탭을 열 때 /api/parcel_tab 으로 그 탭 데이터만 조회한다.
#   · 첫 조회 결과의 재계산에 필요한 중간값(land·building·floors·aug·valuation 등)을 필지(PNU)별로
#     30분 동안 메모리에 보관한다. 캐시가 비면(서버 재시작 등) 같은 주소로 경량 조회를 한 번 다시 돌려 복원한다.
_LAZY_CTX_TTL_SEC = 1800
_LAZY_CTX_MAX = 48
_LAZY_CTX_CACHE = {}


def _pending_tabs_for_lazy(prop_kind):
    """lazy 첫 조회 뒤 클라이언트가 탭을 열 때 추가로 불러와야 하는 탭 목록.
    · 실거래/유사거래 목록은 추정시세 산정·대표 거래가에 이미 쓴 것을 그대로 캐시 재사용한다.
    · 아파트는 단지 내 상가(apt_commercial)가 실거래·유사거래·매물 탭 전환에 필요해 그때 받는다.
    · 유형 미확인/기타(비거래 시설)는 추정시세·유사거래·매물을 아예 호출하지 않고 토지·건물만 받는다."""
    pk = prop_kind or ""
    if pk in ("", "기타"):
        return ["land", "building"]
    pending = ["land", "building", "listings"]
    if pk in ("아파트", "연립·다세대", "오피스텔"):
        pending.append("similar")
    if pk == "아파트":
        pending.append("deals")
    return pending


def _lazy_ctx_key(pnu, q=""):
    p = re.sub(r"\D", "", str(pnu or ""))
    if len(p) == 19:
        return "pnu:" + p
    qq = re.sub(r"\s+", " ", str(q or "").strip())
    return ("q:" + qq) if qq else ""


def _lazy_ctx_store(q, ctx):
    found = (ctx or {}).get("found") or {}
    land = (ctx or {}).get("land")
    keys = set()
    for cand in ((ctx or {}).get("store_pnu"), found.get("pnu"), (land.get("pnu") if isinstance(land, dict) else "")):
        k = _lazy_ctx_key(cand, "")
        if k:
            keys.add(k)
    if not keys:
        k = _lazy_ctx_key("", q)
        if k:
            keys.add(k)
    if not keys:
        return
    now = time.time()
    try:
        for k in [k for k, v in list(_LAZY_CTX_CACHE.items()) if now - v["ts"] > _LAZY_CTX_TTL_SEC]:
            _LAZY_CTX_CACHE.pop(k, None)
        while len(_LAZY_CTX_CACHE) >= _LAZY_CTX_MAX:
            oldest = min(_LAZY_CTX_CACHE.items(), key=lambda kv: kv[1]["ts"])[0]
            _LAZY_CTX_CACHE.pop(oldest, None)
    except Exception:
        pass
    for k in keys:
        _LAZY_CTX_CACHE[k] = {"ts": now, "ctx": ctx}


def _lazy_ctx_get(pnu, q=""):
    key = _lazy_ctx_key(pnu, q)
    hit = _LAZY_CTX_CACHE.get(key) if key else None
    if not hit:
        return None
    if (time.time() - hit["ts"]) > _LAZY_CTX_TTL_SEC:
        _LAZY_CTX_CACHE.pop(key, None)
        return None
    return hit["ctx"]


def _lazy_ctx_rebuild(q, host_url):
    """컨텍스트 캐시가 비었을 때 같은 주소로 경량 조회를 한 번 더 돌려 복원한다(서버 재시작·다른 인스턴스 대비)."""
    if not q:
        return None
    payload = None
    for kind, data in _lookup_pipeline(q, host_url, lazy=True):
        if kind == "done":
            payload = data
        elif kind == "error":
            return None
    if not payload:
        return None
    pnu = (payload.get("store_pnu") or "") or ((payload.get("place") or {}).get("pnu") or "")
    return _lazy_ctx_get(pnu, q)


@app.get("/api/parcel_tab")
def parcel_tab():
    """[2026.12.28.4] 탭별 지연 로딩 전용 API — /map 첫 조회(lazy=1) 뒤 탭을 열 때 그 탭 데이터만 조회한다.
    tab=land|building|deals|similar|listings|act · refresh=1 이면 SWR 우회 + 컨텍스트 재구축(사실 자료 캐시는 재사용,
    행위제한 탭 act 만 토지이음에서 실제로 다시 받도록 사실 자료 캐시까지 우회).
    로그인 잠금(_MAP_API_PROTECTED) 적용."""
    tab = (request.args.get("tab") or "").strip().lower()
    if tab not in ("land", "building", "deals", "similar", "listings", "act"):
        return jsonify(ok=False, error="tab 값이 올바르지 않습니다."), 400
    refresh = _arg_truthy(request.args.get("refresh"))
    # [2026.12.31.18] .64 — refresh=1 은 SWR 최종 결과만 건너뛰고 사실 자료 캐시는 재사용한다.
    #   단, 행위제한 탭(act)은 토지이음 행위제한을 실제로 다시 받아야 하므로 사실 자료 캐시까지 우회한다.
    tok_f = _FORCE_REFRESH.set(True) if refresh else None
    tok_b = _CACHE_BYPASS.set(True) if (refresh and tab == "act") else None
    try:
        return _parcel_tab_impl(tab, refresh)
    finally:
        if tok_f is not None:
            _FORCE_REFRESH.reset(tok_f)
        if tok_b is not None:
            _CACHE_BYPASS.reset(tok_b)


def _parcel_tab_impl(tab, refresh=False):
    args = request.args
    pnu = re.sub(r"\D", "", args.get("pnu") or "")
    q = (args.get("q") or "").strip()
    if tab == "act":
        if len(pnu) != 19:
            return jsonify(ok=False, pnu=pnu, error="PNU(19자리)가 필요합니다."), 400
        body, status = _land_act_data(pnu)
        return jsonify(body), status

    ctx = None
    if refresh:
        ctx = _lazy_ctx_rebuild(q, request.host_url) if q else _lazy_ctx_get(pnu if len(pnu) == 19 else "", q)
    else:
        ctx = _lazy_ctx_get(pnu if len(pnu) == 19 else "", q)
    if ctx is None and q:
        ctx = _lazy_ctx_rebuild(q, request.host_url)
    if ctx is None:
        return jsonify(ok=False, code="CTX_MISSING", error="필지 정보를 다시 불러와 주세요."), 409
    if refresh:
        # 기존 컨텍스트를 재사용한 경우에도 이 탭 계산값·지연 플래그를 비운다(강제 갱신).
        ctx = dict(ctx)
        ctx["computed"] = {}
        if isinstance(ctx.get("land"), dict):
            lnd2 = dict(ctx["land"])
            lnd2.pop("ownership", None)
            lnd2.pop("road_ownership", None)
            ctx["land"] = lnd2
        aug2 = dict(ctx.get("aug") or {})
        aug2.pop("similar_trades_full", None)
        aug2.pop("similar_meta_full", None)
        if aug2.get("sim_rent_deferred") is not None:
            aug2["sim_rent_deferred"] = True
        ctx["aug"] = aug2
        _lazy_ctx_store(ctx.get("q") or q, ctx)
    try:
        body = _parcel_tab_body(tab, ctx)
    except Exception as e:
        return jsonify(ok=False, error=f"{tab} 정보를 불러오지 못했습니다: {str(e)[:160]}"), 500
    body["ok"] = True
    body["tab"] = tab
    return jsonify(body)


def _parcel_tab_body(tab, ctx):
    """탭 응답 본문 메모 — 같은 필지 컨텍스트(ctx) 안에서 탭별로 한 번 계산한 결과를 재사용한다(refresh=1 이면 ctx 가 새로 만들어짐)."""
    computed = ctx.setdefault("computed", {})
    if tab in computed:
        return computed[tab]
    out = _parcel_tab_body_compute(tab, ctx)
    computed[tab] = out
    return out


def _parcel_tab_body_compute(tab, ctx):
    """탭별 응답 본문 — 첫 조회 컨텍스트(ctx)와 캐시된 외부 응답만으로 그 탭 데이터를 계산한다."""
    pnu = ctx.get("store_pnu") or ""
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        pnu = ((ctx.get("found") or {}).get("pnu") or "")
    if not (isinstance(pnu, str) and len(pnu) == 19 and pnu.isdigit()):
        pnu = ""
    prop_kind = ctx.get("prop_kind") or ""
    building = ctx.get("building")
    floors = ctx.get("floors") or []
    land = ctx.get("land")
    lat, lng = ctx.get("lat"), ctx.get("lng")
    umd = ctx.get("umd") or ""
    computed = ctx.setdefault("computed", {})
    try:
        host_url = request.host_url
    except Exception:
        host_url = ""

    def _stores():
        if "stores" not in computed:
            computed["stores"] = stores_for_pnu(pnu) if pnu else []
        return computed["stores"]

    def _apt_commercial():
        if prop_kind != "아파트":
            return None
        if "apt_commercial" not in computed:
            try:
                computed["apt_commercial"] = _apt_commercial_info(lat, lng, _stores(), floors, pnu=pnu, umd=umd)
            except Exception:
                computed["apt_commercial"] = None
        return computed["apt_commercial"]

    if tab == "land":
        lnd = dict(land) if isinstance(land, dict) else (land if land is not None else {})
        ownership = lnd.get("ownership") if isinstance(lnd, dict) else None
        road_ownership = lnd.get("road_ownership") if isinstance(lnd, dict) else None
        if not ownership and pnu:
            try:
                ownership = _vworld_land_ownership(pnu, host_url, (lnd or {}).get("jimok") or "")
            except Exception:
                ownership = {"available": False, "pnu": pnu, "reason": "error"}
            try:
                road_ownership = _road_owner_note((lnd or {}).get("jimok") or "", ownership)
            except Exception:
                road_ownership = None
            if isinstance(lnd, dict):
                lnd["ownership"] = ownership
                lnd["road_ownership"] = road_ownership
                ctx["land"] = lnd
        return {"land": lnd, "land_ownership": ownership, "road_ownership": road_ownership}

    if tab == "building":
        stores = _stores()
        store_data = ctx.get("store_data") or _store_payload()
        building_history = None
        if pnu:
            try:
                building_history = _permit_history_cached(pnu)
            except Exception:
                building_history = None
        exclusive_parts = None
        dong_data = None
        if prop_kind in ("아파트", "연립·다세대", "오피스텔") and pnu:
            try:
                exclusive_parts = _exclusive_parts_info(pnu)
            except Exception:
                exclusive_parts = None
            try:
                dong_data = _dong_data(pnu)
            except Exception:
                dong_data = None
        # [2026.12.31.9] .55 2번 — 건축물대장 주차대수·세대수(공통 키 폴백 + 동별 표제부 합산 폴백)
        building_parking = _building_parking_info(building)
        _dd_tot = _dong_parking_totals(dong_data)
        if not building_parking.get("parking_cnt") and _dd_tot.get("parking_cnt"):
            building_parking["parking_cnt"] = _dd_tot["parking_cnt"]
        if not building_parking.get("hhld_cnt") and _dd_tot.get("hhld_cnt"):
            building_parking["hhld_cnt"] = _dd_tot["hhld_cnt"]
        try:
            floor_rent = compute_floor_rent(lat, lng, prop_kind, floors=floors, building=building)
        except Exception:
            floor_rent = None
        rent_market = None
        try:
            val = ctx.get("valuation") or {}
            aug = ctx.get("aug") or {}
            rent_market = compute_rent_market(
                lat, lng, prop_kind,
                target_area=val.get("target_area") or 0,
                sale_est=val.get("est_total") or 0,
                building=building, umd=umd,
                rent_trades=aug.get("rent_trades") or [],
                danji_id=aug.get("danji_id"),
                similar_trades=aug.get("similar_trades") or [],
            )
        except Exception:
            rent_market = None
        return {
            "building_history": building_history,
            "building_source": ctx.get("building_source") or "",
            "building_source_note": ctx.get("building_source_note") or "",
            "dongs": ((building or {}).get("dongs") or []),
            "total_area_sum": (building or {}).get("total_area_sum") or 0,
            "arch_area_sum": (building or {}).get("arch_area_sum") or 0,
            "stores": stores,
            "store_stdr_ym": store_data.get("stdrYm"),
            "store_source": store_data.get("source") or "소상공인시장진흥공단 상가(상권)정보",
            "floors": floors,
            "floor_source": ctx.get("floor_source") or "",
            "floor_fetched": ctx.get("floor_fetched") or "",
            "exclusive_parts": exclusive_parts,
            "dong_data": dong_data,
            "building_parking": building_parking,
            "apt_commercial": _apt_commercial(),
            "floor_rent": floor_rent,
            "rent_market": rent_market,
        }

    if tab == "listings":
        aug = ctx.get("aug") or {}
        try:
            listings, listing_meta = build_listings(
                lat, lng, prop_kind, ctx.get("jkey") or "", building, ctx.get("danji_items") or [],
                umd, danji=aug.get("danji"), target_pnu=pnu, floors=floors, shop_house=ctx.get("shop_house"),
            )
        except Exception:
            listings, listing_meta = [], None
        return {"listings": listings or [], "listing_meta": listing_meta, "apt_commercial": _apt_commercial()}

    if tab == "deals":
        aug = ctx.get("aug") or {}
        return {
            "exact_trades": aug.get("exact_trades") or [],
            "nearby_trades": aug.get("nearby_trades") or [],
            "trades_meta": aug.get("trades_meta") or None,
            "apt_commercial": _apt_commercial(),
        }

    if tab == "similar":
        aug = ctx.get("aug") or {}
        similar = list(aug.get("similar_trades") or [])
        meta = aug.get("similar_meta") or {}
        # [2027.01.02.1] .88 2번 — 저장된 유사거래에도 주소 힌트·대상 좌표·단지 목록으로 좌표 보강
        _sim_hint = ((ctx.get("found") or {}).get("address") or ctx.get("q") or umd or "")
        _sim_near = (lat, lng) if (lat is not None and lng is not None) else None
        _sim_danjis = ctx.get("danji_items") or None
        if aug.get("similar_trades_full") is not None:
            similar = aug.get("similar_trades_full") or similar
            meta = aug.get("similar_meta_full") or meta
        elif aug.get("sim_rent_deferred") and prop_kind in ("아파트", "연립·다세대", "오피스텔") and lat is not None and lng is not None:
            try:
                rent_sim = _fintate_rent_similar_items(lat, lng, prop_kind, umd=umd, target_pnu=pnu, limit=10, danji_id=aug.get("danji_id")) or []
            except Exception:
                rent_sim = []
            if rent_sim:
                similar = similar + rent_sim
            similar = _backfill_similar_coords(similar, _sim_danjis, addr_hint=_sim_hint, near=_sim_near)
            flags = aug.get("similar_flags") or {}
            meta = _compose_similar_meta(prop_kind, similar, apt_live=bool(flags.get("apt_live")), base_sim=bool(flags.get("base_sim")))
            aug["similar_trades_full"] = similar
            aug["similar_meta_full"] = meta
            aug["sim_rent_deferred"] = False
        # [2027.01.01.21] .87 1번 — 저장된 유사거래 목록에도 같은 단지 좌표 보강을 한 번 더 적용
        similar = _backfill_similar_coords(similar, _sim_danjis, addr_hint=_sim_hint, near=_sim_near)
        return {"similar_trades": _similar_display_trades(prop_kind, similar, lat, lng), "similar_meta": meta, "apt_commercial": _apt_commercial()}

    return {}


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


# ── [2026.12.31.1] .47 — 연결된 로그인 수단(linked_providers) 직렬화 ────────────────
#   · users.provider + has_password + user_identities(소셜 계정 연결 기록)를 합쳐
#     ["email", "naver"] 같은 배열로 내려준다(중복 제거 · 이메일→카카오→네이버→구글 순).
#   · provider_id 같은 내부 식별자는 내려주지 않는다.
#   · user_identities 조회가 실패해도 users 행만으로 계산해 로그인·프로필 응답을 막지 않는다.
def _user_linked_providers(conn, u):
    if not u:
        return []
    identities = []
    try:
        uid = u["id"]
        if supabase_store.is_enabled():
            identities = supabase_store.list_user_identities(uid)
        elif conn is not None:
            identities = auth_db.list_user_identities(conn, uid)
    except Exception:
        identities = []
    return auth_db.compute_linked_providers(u, identities)


def _public_user(conn, u):
    """public_user + linked_providers — /api/auth/me 등 사용자 응답 공통 직렬화."""
    if not u:
        return None
    try:
        return auth_db.public_user(u, linked_providers=_user_linked_providers(conn, u))
    except Exception:
        return auth_db.public_user(u)


# ── [2026.12.28.1] 매물분석(/map)·조회/분석 API 로그인 필수 잠금 ─────────────────────
#   · 로그인 화면·헬스체크·정적 자산·인증 API 는 공개 유지하고, 조회·분석·외부 API 쿼터를 쓰는
#     엔드포인트만 로그인 세션(활성 계정)을 요구한다. 미인증은 401 {"ok":false,"error":"login_required"}.
_LOGIN_CACHE = {}
_LOGIN_CACHE_TTL_SEC = 15.0
_MAP_API_PROTECTED = (
    "/api/lookup", "/api/lookup_stream", "/api/parcel_tab", "/api/quick_parcel", "/api/addr_suggest",
    "/api/mortgage_rates", "/api/exclusive_dong", "/api/land_ownership", "/api/ledger_building",
    "/api/legal_parcel_prefill", "/api/address_search",
    "/api/stores", "/api/floors", "/api/trades", "/api/parcel_trades",
    "/api/land_act", "/api/ordinance", "/api/law_search", "/api/land_plan_detail",
    "/api/parcel_polygon", "/api/tile", "/api/map_image", "/api/legal_place",
    "/api/broker_suggest", "/api/broker_search", "/api/broker_index_status", "/api/biz_status",
    "/api/registry-pdf/", "/api/analysis_reports", "/api/deck_draft", "/api/parcel_3d_context", "/api/parcel_static_map",
)


def _login_user_cached(token):
    """세션 쿠키 → 활성 사용자. 매 요청마다 Supabase/DB 를 치지 않도록 15초 캐시."""
    if not token:
        return None
    now = time.time()
    hit = _LOGIN_CACHE.get(token)
    if hit and hit[0] > now:
        return hit[1]
    conn = _get_listings_db()
    try:
        u = _current_user(conn)
    except Exception:
        u = None
    finally:
        _close_db(conn)
    try:
        if len(_LOGIN_CACHE) > 800:
            _LOGIN_CACHE.clear()
        _LOGIN_CACHE[token] = (now + _LOGIN_CACHE_TTL_SEC, u)
    except Exception:
        pass
    return u


def _require_login():
    """[2026.12.28.1] 로그인/활성 계정 검사 — 실패 시 (None, (응답, 상태코드))."""
    token = request.cookies.get(auth_db.SESSION_COOKIE_NAME) or ""
    u = _login_user_cached(token)
    if not u:
        return None, (jsonify(ok=False, error="login_required", code="UNAUTH"), 401)
    try:
        status = u["status"]
    except Exception:
        status = (u or {}).get("status") if isinstance(u, dict) else None
    if str(status or "active") != "active":
        return None, (jsonify(ok=False, error="login_required", code="FORBIDDEN", status=status), 403)
    return u, None


def _path_is_protected(path):
    p = path or ""
    for pref in _MAP_API_PROTECTED:
        if pref.endswith("/"):
            if p.startswith(pref):
                return True
        elif p == pref or p.startswith(pref + "/"):
            return True
    return False


@app.before_request
def _auth_gate_map_apis():
    if request.method == "OPTIONS":
        return None
    if not _path_is_protected(request.path):
        return None
    _u, err = _require_login()
    if err:
        return err
    return None


# ── [2026.12.31.12] .58 4번 — 사업성 분석 '상세 입력' 자동 저장(deck_draft) ──────────────────────
#   · 새 테이블 없이 기존 app_settings 공용 JSON 테이블(key = deck_draft:{user_id}:{pnu})을 그대로 쓴다.
#   · 로그인 필수 · key 의 user_id 는 세션 사용자로만 만든다(타 사용자 키 접근 불가).
#   · 계정당 최근 50개 LRU 자동 정리(색인 키 deck_draft_idx:{user_id} = {pnu: saved_ts}).
#   · Supabase 테이블이 없으면(PGRST205/404) SQLite app_settings 로 안전 폴백.
DECK_DRAFT_PREFIX = "deck_draft"
DECK_DRAFT_INDEX_PREFIX = "deck_draft_idx"
DECK_DRAFT_MAX_PER_USER = 50
DECK_DRAFT_MAX_BYTES = 64 * 1024
_DECK_DRAFT_LOCK = threading.Lock()


def _dd_key(uid, pnu):
    return f"{DECK_DRAFT_PREFIX}:{int(uid)}:{pnu}"


def _dd_idx_key(uid):
    return f"{DECK_DRAFT_INDEX_PREFIX}:{int(uid)}"


def _settings_get_raw(key):
    """캐시 없이 app_settings 한 건 읽기(Supabase 우선 → SQLite 폴백). 없으면 None."""
    global _APP_SETTINGS_SUPABASE_MISSING
    if _app_settings_supabase_mode():
        try:
            v = supabase_store.get_app_setting(key, None)
            return None if v is None else str(v)
        except Exception as e:  # noqa: BLE001
            if _app_settings_table_missing(str(e)):
                _APP_SETTINGS_SUPABASE_MISSING = True
            else:
                return None
    try:
        conn = auth_db.get_db()
        try:
            row = conn.execute("SELECT v FROM app_settings WHERE k = ?", (key,)).fetchone()
            return str(row[0]) if row is not None else None
        finally:
            conn.close()
    except Exception:
        return None


def _settings_del_raw(key):
    global _APP_SETTINGS_SUPABASE_MISSING
    ok = False
    if _app_settings_supabase_mode():
        try:
            ok = bool(supabase_store.delete_app_setting(key))
        except Exception as e:  # noqa: BLE001
            if _app_settings_table_missing(str(e)):
                _APP_SETTINGS_SUPABASE_MISSING = True
            ok = False
    if not ok:
        try:
            conn = auth_db.get_db()
            try:
                conn.execute("DELETE FROM app_settings WHERE k = ?", (key,))
                conn.commit()
                ok = True
            finally:
                conn.close()
        except Exception:
            ok = False
    with _APP_SETTINGS_LOCK:
        _APP_SETTINGS_CACHE.pop(key, None)
    return ok


def _dd_parse(raw):
    if not raw:
        return None
    try:
        o = json.loads(raw)
    except Exception:
        return None
    if not isinstance(o, dict) or not isinstance(o.get("data"), dict):
        return None
    return {
        "pnu": str(o.get("pnu") or ""),
        "data": o.get("data") or {},
        "updated_at": str(o.get("updated_at") or ""),
        "saved_ts": int(o.get("saved_ts") or 0),
    }


def _dd_index_load(uid):
    raw = _settings_get_raw(_dd_idx_key(uid))
    try:
        o = json.loads(raw or "{}")
        return {str(k): int(v) for k, v in o.items()} if isinstance(o, dict) else {}
    except Exception:
        return {}


def _dd_index_save(uid, idx):
    try:
        _app_setting_set(_dd_idx_key(uid), json.dumps(idx, separators=(",", ":")))
    except Exception:
        pass


def _dd_trim_lru(uid, pnu, saved_ts):
    with _DECK_DRAFT_LOCK:
        idx = _dd_index_load(uid)
        idx[pnu] = int(saved_ts or int(time.time() * 1000))
        if len(idx) > DECK_DRAFT_MAX_PER_USER:
            ordered = sorted(idx.items(), key=lambda kv: kv[1])
            for k, _ts in ordered[: len(idx) - DECK_DRAFT_MAX_PER_USER]:
                if k == pnu:
                    continue
                _settings_del_raw(_dd_key(uid, k))
                idx.pop(k, None)
        _dd_index_save(uid, idx)


@app.get("/api/deck_draft")
def deck_draft_get():
    """[2026.12.31.12] .58 4번 — 내(세션 사용자) 지번(PNU)의 상세 입력 자동 저장본 읽기."""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        pnu = (request.args.get("pnu") or "").strip()
        if not re.fullmatch(r"\d{19}", pnu):
            return jsonify(ok=False, error="필지번호(PNU 19자리)가 필요합니다."), 400
        draft = _dd_parse(_settings_get_raw(_dd_key(u["id"], pnu)))
        return jsonify(ok=True, draft=draft)
    finally:
        _close_db(conn)


@app.put("/api/deck_draft")
def deck_draft_put():
    """[2026.12.31.12] .58 4번 — 내(세션 사용자) 지번(PNU)의 상세 입력 자동 저장본 쓰기(최근 50개 LRU)."""
    b = request.get_json(silent=True) or {}
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        pnu = str(b.get("pnu") or "").strip()
        if not re.fullmatch(r"\d{19}", pnu):
            return jsonify(ok=False, error="필지번호(PNU 19자리)가 필요합니다."), 400
        data = b.get("data")
        if not isinstance(data, dict):
            return jsonify(ok=False, error="저장할 입력 데이터가 필요합니다."), 400
        saved_ts = int(b.get("saved_ts") or int(time.time() * 1000))
        payload = {
            "v": 1, "pnu": pnu, "data": data,
            "updated_at": str(b.get("updated_at") or _now_utc_str())[:40],
            "saved_ts": saved_ts,
        }
        raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        if len(raw.encode("utf-8")) > DECK_DRAFT_MAX_BYTES:
            return jsonify(ok=False, error="저장할 입력이 너무 큽니다."), 413
        mode, ok = _app_setting_set(_dd_key(u["id"], pnu), raw)
        if not ok:
            return jsonify(ok=False, error="저장하지 못했어요."), 500
        _dd_trim_lru(u["id"], pnu, saved_ts)
        return jsonify(ok=True, saved_ts=saved_ts, updated_at=payload["updated_at"], storage=mode)
    finally:
        _close_db(conn)


@app.delete("/api/deck_draft")
def deck_draft_delete():
    """[2026.12.31.12] .58 4번 — 내(세션 사용자) 지번(PNU)의 상세 입력 자동 저장본 삭제(↺ 기본값으로)."""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        pnu = (request.args.get("pnu") or "").strip()
        if not re.fullmatch(r"\d{19}", pnu):
            return jsonify(ok=False, error="필지번호(PNU 19자리)가 필요합니다."), 400
        _settings_del_raw(_dd_key(u["id"], pnu))
        with _DECK_DRAFT_LOCK:
            idx = _dd_index_load(u["id"])
            if pnu in idx:
                idx.pop(pnu, None)
                _dd_index_save(u["id"], idx)
        return jsonify(ok=True, deleted=True)
    finally:
        _close_db(conn)


# ── [2026.12.28.1] 분석 리포트 30일 임시 보관(analysis_reports) ────────────────────────
#   · user_id + pnu 기준 임시 보관, expires_at = now + 30일.
#   · 매물과 연결(POST /link)하면 listing_id 를 연결하고 expires_at = NULL 로 영구 보관 전환.
#   · Supabase 에 테이블이 없으면(PGRST205/404) 앱이 죽지 않고 SQLite 폴백으로 안전 저장한다.
ANALYSIS_REPORT_TTL_SEC = 30 * 24 * 3600
_ANALYSIS_REPORTS_SUPABASE_MISSING = False


class _ReportTableMissing(Exception):
    pass


def _now_utc_str(ts=None):
    return time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(ts if ts is not None else time.time()))


def _reports_supabase_mode():
    return bool(supabase_store.is_enabled()) and not _ANALYSIS_REPORTS_SUPABASE_MISSING


def _report_supabase_call(fn, *args, **kwargs):
    global _ANALYSIS_REPORTS_SUPABASE_MISSING
    try:
        return fn(*args, **kwargs)
    except RuntimeError as e:
        msg = str(e)
        if ("PGRST205" in msg) or ("(404)" in msg) or ("Could not find the table" in msg) or ("does not exist" in msg and "analysis_reports" in msg):
            if not _ANALYSIS_REPORTS_SUPABASE_MISSING:
                _ANALYSIS_REPORTS_SUPABASE_MISSING = True
                try:
                    app.logger.warning("[analysis_reports] Supabase 테이블 없음 → SQLite 폴백 전환. supabase_schema.sql 의 analysis_reports DDL 을 실행해 주세요.")
                except Exception:
                    pass
            raise _ReportTableMissing()
        raise


def _report_row_public(r):
    if r is None:
        return None
    d = {k: r[k] for k in r.keys()} if hasattr(r, "keys") else dict(r)
    try:
        payload = json.loads(d.get("payload_json") or "{}")
        if not isinstance(payload, dict):
            payload = {}
    except Exception:
        payload = {}
    return {
        "id": d.get("id"),
        "user_id": d.get("user_id"),
        "pnu": d.get("pnu") or "",
        "address": d.get("address") or "",
        "target_type": d.get("target_type") or "",
        "title": d.get("title") or "",
        "payload": payload,
        "listing_id": d.get("listing_id"),
        "created_at": d.get("created_at") or "",
        "updated_at": d.get("updated_at") or "",
        "expires_at": d.get("expires_at"),
    }


def _ar_purge(uid, now):
    if _reports_supabase_mode():
        try:
            _report_supabase_call(supabase_store.purge_expired_analysis_reports, uid, now)
            return
        except _ReportTableMissing:
            pass
    conn = auth_db.get_db()
    try:
        conn.execute(
            "DELETE FROM analysis_reports WHERE user_id = ? AND listing_id IS NULL AND expires_at IS NOT NULL AND expires_at < ?",
            (int(uid), int(now)),
        )
        conn.commit()
    finally:
        conn.close()


def _ar_list(uid, pnu=""):
    now = int(time.time())
    _ar_purge(uid, now)
    if _reports_supabase_mode():
        try:
            rows = _report_supabase_call(supabase_store.list_analysis_reports, uid, pnu)
            return [_report_row_public(r) for r in (rows or [])], "supabase"
        except _ReportTableMissing:
            pass
    conn = auth_db.get_db()
    try:
        if pnu:
            rows = conn.execute(
                "SELECT * FROM analysis_reports WHERE user_id = ? AND pnu = ? ORDER BY updated_at DESC, id DESC",
                (int(uid), pnu),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM analysis_reports WHERE user_id = ? ORDER BY updated_at DESC, id DESC",
                (int(uid),),
            ).fetchall()
        return [_report_row_public(r) for r in rows], "sqlite_fallback"
    finally:
        conn.close()


def _ar_get(uid, rid):
    """소유자 검증 포함 단건 조회 — (row_dict or None, err_response or None)."""
    if _reports_supabase_mode():
        try:
            row = _report_supabase_call(supabase_store.get_analysis_report, rid)
        except _ReportTableMissing:
            row = None
            if not _reports_supabase_mode():
                pass
            else:
                return None, (jsonify(ok=False, error="report not found"), 404)
        else:
            if not row:
                return None, (jsonify(ok=False, error="report not found"), 404)
            if int(row.get("user_id") or 0) != int(uid):
                return None, (jsonify(ok=False, error="본인 리포트만 접근할 수 있습니다.", code="FORBIDDEN"), 403)
            return row, None
    conn = auth_db.get_db()
    try:
        row = conn.execute("SELECT * FROM analysis_reports WHERE id = ?", (int(rid),)).fetchone()
        if not row:
            return None, (jsonify(ok=False, error="report not found"), 404)
        if int(row["user_id"]) != int(uid):
            return None, (jsonify(ok=False, error="본인 리포트만 접근할 수 있습니다.", code="FORBIDDEN"), 403)
        return {k: row[k] for k in row.keys()}, None
    finally:
        conn.close()


def _ar_validate_listing_owner(u, lid):
    """리포트를 연결할 매물이 본인 소유인지 검증 — (True, None) / (False, err)."""
    try:
        lid = int(lid)
    except Exception:
        return False, (jsonify(ok=False, error="listing_id 가 필요합니다."), 400)
    if supabase_store.is_enabled():
        old = supabase_store.get_listing(lid)
    else:
        conn = auth_db.get_db()
        try:
            old = conn.execute("SELECT id, owner_user_id FROM listings WHERE id = ?", (lid,)).fetchone()
        finally:
            conn.close()
    if not old:
        return False, (jsonify(ok=False, error="매물을 찾을 수 없습니다."), 404)
    owner = old["owner_user_id"] if not isinstance(old, dict) else old.get("owner_user_id")
    role = u["role"] if not isinstance(u, dict) else u.get("role")
    if int(owner or 0) != int(u["id"]) and role != "admin":
        return False, (jsonify(ok=False, error="본인 매물에만 연결할 수 있습니다."), 403)
    return True, (lid, None)


def _ar_payload_json(b):
    payload = b.get("payload")
    if payload is None:
        payload = b.get("payload_json")
    if isinstance(payload, str):
        try:
            payload = json.loads(payload or "{}")
        except Exception:
            payload = {}
    if not isinstance(payload, dict):
        payload = {}
    txt = json.dumps(payload, ensure_ascii=False)
    if len(txt) > 400000:
        return None
    return txt


@app.get("/api/analysis_reports")
def analysis_reports_list():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        pnu = (request.args.get("pnu") or "").strip()
        if pnu and not re.fullmatch(r"\d{19}", pnu):
            pnu = ""
        items, mode = _ar_list(u["id"], pnu)
        return jsonify(
            ok=True, items=items, storage=mode, storage_fallback=(mode != "supabase"),
            ddl_file="supabase_schema.sql",
        )
    finally:
        _close_db(conn)


@app.post("/api/analysis_reports")
def analysis_reports_create():
    b = request.get_json(silent=True) or {}
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        pnu = str(b.get("pnu") or "").strip()
        if not re.fullmatch(r"\d{19}", pnu):
            return jsonify(ok=False, error="필지번호(PNU 19자리)가 필요합니다."), 400
        address = str(b.get("address") or "").strip()[:300]
        target_type = str(b.get("target_type") or "").strip()[:30]
        title = str(b.get("title") or "").strip()[:200] or address or "분석 리포트"
        payload_json = _ar_payload_json(b)
        if payload_json is None:
            return jsonify(ok=False, error="리포트 내용이 너무 큽니다."), 413
        now_ts = int(time.time())
        now_s = _now_utc_str(now_ts)
        lid = b.get("listing_id")
        lid_val = None
        expires_at = now_ts + ANALYSIS_REPORT_TTL_SEC
        if lid not in (None, "", 0, "0"):
            ok, res = _ar_validate_listing_owner(u, lid)
            if not ok:
                return res
            lid_val = res[0]
            expires_at = None
        data = {
            "user_id": int(u["id"]), "pnu": pnu, "address": address,
            "target_type": target_type, "title": title, "payload_json": payload_json,
            "listing_id": lid_val, "created_at": now_s, "updated_at": now_s,
            "expires_at": expires_at,
        }
        if _reports_supabase_mode():
            try:
                row = _report_supabase_call(supabase_store.create_analysis_report, data)
                return jsonify(ok=True, report=_report_row_public(row), storage="supabase"), 201
            except _ReportTableMissing:
                pass
        conn2 = auth_db.get_db()
        try:
            cols = list(data.keys())
            cur = conn2.execute(
                f"INSERT INTO analysis_reports ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})",
                tuple(data[c] for c in cols),
            )
            conn2.commit()
            row = conn2.execute("SELECT * FROM analysis_reports WHERE id = ?", (cur.lastrowid,)).fetchone()
            return jsonify(ok=True, report=_report_row_public(row), storage="sqlite_fallback", storage_fallback=True, ddl_file="supabase_schema.sql"), 201
        finally:
            conn2.close()
    finally:
        _close_db(conn)


def _ar_update_impl(rid):
    b = request.get_json(silent=True) or {}
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        old, err2 = _ar_get(u["id"], rid)
        if err2:
            return err2
        now_ts = int(time.time())
        now_s = _now_utc_str(now_ts)
        patch = {"updated_at": now_s}
        if "address" in b:
            patch["address"] = str(b.get("address") or "").strip()[:300]
        if "target_type" in b:
            patch["target_type"] = str(b.get("target_type") or "").strip()[:30]
        if "title" in b:
            patch["title"] = str(b.get("title") or "").strip()[:200]
        if ("payload" in b) or ("payload_json" in b):
            pj = _ar_payload_json(b)
            if pj is None:
                return jsonify(ok=False, error="리포트 내용이 너무 큽니다."), 413
            patch["payload_json"] = pj
        if "listing_id" in b and b.get("listing_id") not in (None, "", 0, "0"):
            ok, res = _ar_validate_listing_owner(u, b.get("listing_id"))
            if not ok:
                return res
            patch["listing_id"] = res[0]
            patch["expires_at"] = None
        # [2026.12.31.12] .58 5번 — 📌 영구 저장: PATCH { expires_at: null } → 30일 만료 해제(영구 보관)
        if "expires_at" in b:
            ev = b.get("expires_at")
            if ev in (None, "", 0, "0"):
                patch["expires_at"] = None
            else:
                try:
                    patch["expires_at"] = int(ev)
                except Exception:
                    pass
        if _reports_supabase_mode():
            try:
                row = _report_supabase_call(supabase_store.update_analysis_report, rid, patch)
                return jsonify(ok=True, report=_report_row_public(row), storage="supabase")
            except _ReportTableMissing:
                pass
        conn2 = auth_db.get_db()
        try:
            sets = ",".join(f"{k}=?" for k in patch.keys())
            conn2.execute(f"UPDATE analysis_reports SET {sets} WHERE id = ?", (*patch.values(), int(rid)))
            conn2.commit()
            row = conn2.execute("SELECT * FROM analysis_reports WHERE id = ?", (int(rid),)).fetchone()
            return jsonify(ok=True, report=_report_row_public(row), storage="sqlite_fallback", storage_fallback=True, ddl_file="supabase_schema.sql")
        finally:
            conn2.close()
    finally:
        _close_db(conn)


@app.patch("/api/analysis_reports/<int:rid>")
@app.put("/api/analysis_reports/<int:rid>")
def analysis_reports_update(rid: int):
    return _ar_update_impl(rid)


@app.delete("/api/analysis_reports/<int:rid>")
def analysis_reports_delete(rid: int):
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        _old, err2 = _ar_get(u["id"], rid)
        if err2:
            return err2
        if _reports_supabase_mode():
            try:
                _report_supabase_call(supabase_store.delete_analysis_report, rid)
                return jsonify(ok=True, deleted_id=rid, storage="supabase")
            except _ReportTableMissing:
                pass
        conn2 = auth_db.get_db()
        try:
            conn2.execute("DELETE FROM analysis_reports WHERE id = ?", (int(rid),))
            conn2.commit()
            return jsonify(ok=True, deleted_id=rid, storage="sqlite_fallback", storage_fallback=True, ddl_file="supabase_schema.sql")
        finally:
            conn2.close()
    finally:
        _close_db(conn)


@app.post("/api/analysis_reports/<int:rid>/link")
def analysis_reports_link(rid: int):
    b = request.get_json(silent=True) or {}
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        _old, err2 = _ar_get(u["id"], rid)
        if err2:
            return err2
        ok, res = _ar_validate_listing_owner(u, b.get("listing_id"))
        if not ok:
            return res
        patch = {"listing_id": res[0], "expires_at": None, "updated_at": _now_utc_str()}
        if _reports_supabase_mode():
            try:
                row = _report_supabase_call(supabase_store.update_analysis_report, rid, patch)
                return jsonify(ok=True, report=_report_row_public(row), linked=True, storage="supabase")
            except _ReportTableMissing:
                pass
        conn2 = auth_db.get_db()
        try:
            conn2.execute(
                "UPDATE analysis_reports SET listing_id = ?, expires_at = NULL, updated_at = ? WHERE id = ?",
                (patch["listing_id"], patch["updated_at"], int(rid)),
            )
            conn2.commit()
            row = conn2.execute("SELECT * FROM analysis_reports WHERE id = ?", (int(rid),)).fetchone()
            return jsonify(ok=True, report=_report_row_public(row), linked=True, storage="sqlite_fallback", storage_fallback=True, ddl_file="supabase_schema.sql")
        finally:
            conn2.close()
    finally:
        _close_db(conn)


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
    # [2026.12.31.16] .62 2번 — 저장된 민감 필드(private_memo · extra_json.owner_info/buyer_tenant_info)를 복호화해 돌려준다.
    return crypto_store.decrypt_listing_row(r)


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
        enc_enabled=crypto_store.enc_enabled(),
    )
    if (request.args.get("diag") or "").strip() == "1":
        out["supabase_diag"] = supabase_store.diagnose()
        out["crypto_diag"] = crypto_store.diag()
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
            user=_public_user(conn, u),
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
        resp = make_response(jsonify(ok=True, user=_public_user(conn, user)), 201)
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
        resp = make_response(jsonify(ok=True, user=_public_user(conn, user)))
        return _set_session_cookie(resp, token)
    finally:
        _close_db(conn)


@app.post("/api/auth/logout")
def auth_logout():
    conn = _get_listings_db()
    try:
        token = request.cookies.get(auth_db.SESSION_COOKIE_NAME) or ""
        try:
            _LOGIN_CACHE.pop(token, None)
        except Exception:
            pass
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
        upd_enc = crypto_store.encrypt_user_payload(updates)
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
                    upd_enc["name"], upd_enc["office_name"], upd_enc["broker_name"],
                    upd_enc["reg_no"], upd_enc["office_addr"], upd_enc["office_phone"],
                    upd_enc["bio"], u["id"],
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (u["id"],)).fetchone()
        return jsonify(ok=True, user=_public_user(conn, row), settings=auth_db.user_office_settings(row))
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
        return jsonify(ok=True, kind=kind, url=data_url, user=_public_user(conn, row))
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
        return jsonify(ok=True, user=_public_user(conn, row))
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
            # [2026.12.31.18] .64 — 가입 경로에 연결된 로그인 수단 전부(user_identities) — 테이블 전체 1회 조회 후 user_id 별 그룹핑
            _ident_map = supabase_store.list_all_user_identities()
            user_list = supabase_store.list_users_with_counts(identities_by_uid=_ident_map)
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
            # [2026.12.31.18] .64 — SQLite 도 user_identities 를 한 번에 읽어 연결된 로그인 수단 전부를 채운다(테이블 없으면 {}).
            _ident_map = auth_db.list_all_user_identities(conn)
            user_list = []
            for r in users:
                _lp = auth_db.compute_linked_providers(r, _ident_map.get(r["id"]) or [])
                d = auth_db.public_user(r, linked_providers=_lp)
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
        return jsonify(ok=True, admin=auth_db.public_user(admin), stats=stats, users=user_list, settings=_app_settings_public())
    finally:
        _close_db(conn)


@app.get("/api/admin/settings")
def admin_get_settings():
    """[2026.12.28.7] 관리자 전용 전역 설정 조회 — 따라하기(BibiTour) 사용자 노출 ON/OFF."""
    conn = _get_listings_db()
    try:
        _, err = _require_admin(conn)
        if err:
            return err
        return jsonify(ok=True, settings=_app_settings_public())
    finally:
        _close_db(conn)


@app.put("/api/admin/settings")
@app.post("/api/admin/settings")
def admin_put_settings():
    """[2026.12.28.7] 관리자 전용 전역 설정 저장 — {tour_enabled: true|false}. 관리자 권한 필수."""
    conn = _get_listings_db()
    try:
        admin, err = _require_admin(conn)
        if err:
            return err
        b = request.get_json(silent=True) or {}
        if "tour_enabled" in b:
            on = _setting_truthy(b.get("tour_enabled"))
            mode, ok = _app_setting_set("tour_enabled", "1" if on else "0")
            if not ok:
                return jsonify(ok=False, error="설정을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요."), 500
            # [2026.12.29.6] 저장 즉시 프로세스 캐시를 비워 다음 /api/config 요청부터 바로 새 값이 읽히게 한다
            with _APP_SETTINGS_LOCK:
                _APP_SETTINGS_CACHE.pop("tour_enabled", None)
            try:
                app.logger.info("[admin_settings] tour_enabled=%s by admin uid=%s (%s)", "1" if on else "0", admin.get("id") if hasattr(admin, "get") else "", mode)
            except Exception:
                pass
        return jsonify(ok=True, settings=_app_settings_public())
    finally:
        _close_db(conn)


# ── [2026.12.31.4] .50 — 주력 권역(로그인 사무소 기준 인접 시·군·구) 주변 실거래 사전 적재 ─────────────
#   · 로그인 사무소의 첫 지도 초기 위치 로직(office_addr → 좌표)을 그대로 재사용해 중심을 잡고,
#     주변 3·7km 링의 역지오코딩으로 걸쳐 있는 시·군·구(본인 구 + 인접 4~6곳)를 찾는다.
#   · 각 구 대표 좌표 × 주거래 유형 5종 = 최대 30버킷(is_core=True)을 순차·저부하로 미리 채운다.
#   · 실행 인증: 관리자 세션 / CRON_SECRET 헤더 / 앱 내부 토큰(X-Warm-Token) 중 하나만(무인증 401·비관리자 403).
#   · 앱은 시작 직후(기본 75초 후)와 하루 중 core 버킷이 20시간 넘게 오래되면 새벽 창(03~07시)에 자동 갱신한다.
NEARBY_WARM_PACE_SEC = float(os.environ.get("NEARBY_WARM_PACE_SEC") or 0.4)
NEARBY_WARM_REFRESH_SEC = 20 * 3600
NEARBY_WARM_TYPES = ("상업·업무", "토지", "단독주택", "연립·다세대", "오피스텔")
NEARBY_WARM_DEFAULT_ADDR = "부산광역시 동래구 사직동 98-8"
NEARBY_WARM_MAX_BUCKETS = NEARBY_CACHE_CORE_MAX  # 30
_WARM_STATE_LOCK = threading.Lock()
_WARM_STATE = {"running": False, "started_at": 0.0, "finished_at": 0.0, "office_addr": "", "center": None,
               "own_district": "", "districts": [], "total": 0, "done": 0, "fresh": 0, "warmed": 0, "failed": 0,
               "rate_limited": False, "items": [], "probes_before": [], "probes_after": [], "error": "",
               "trigger": "", "cache": {}}
_WARM_PLAN_CACHE = {"addr": "", "ts": 0.0, "plan": None}
_WARM_AUTO = {"last_try": 0.0, "boot_checked": False}
_WARM_PROBES_BEFORE = (("사직동 62-9", "부산광역시 동래구 사직동 62-9"), ("사직동 98-8", "부산광역시 동래구 사직동 98-8"))
_WARM_PROBES_AFTER = (("사직동 62-9", "부산광역시 동래구 사직동 62-9"), ("사직동 60-46", "부산광역시 동래구 사직동 60-46"),
                      ("사직동 98-8", "부산광역시 동래구 사직동 98-8"))


def _sigungu_from_jibun(addr):
    """'부산 동래구 사직동 98-8' → '부산 동래구' (시·군·구 묶음 이름)."""
    toks = str(addr or "").split()
    if not toks:
        return ""
    if len(toks) == 1:
        return toks[0]
    sido_short = re.sub(r"(특별자치시|특별자치도|광역시|특별시|도|시)$", "", toks[0])
    sig = ""
    for t in toks[1:4]:
        if t.endswith(("구", "군")) or t.endswith("시"):
            sig = t
            break
    return (sido_short + " " + sig).strip() if sig else sido_short


def _nearby_ring_points(lat, lng, radii_m=(3000, 7000), bearings=8):
    pts = []
    for r in radii_m:
        for k in range(bearings):
            ang = 2 * math.pi * k / bearings
            dy = r * math.cos(ang)
            dx = r * math.sin(ang)
            pts.append((lat + dy / 111320.0, lng + dx / (111320.0 * max(0.2, math.cos(math.radians(lat))))))
    return pts


def _nearby_core_plan(office_addr="", lat=None, lng=None, types=None, use_cache=True):
    """주력 권역 계획 — {office_addr, center, own_district, districts, buckets}."""
    now = time.time()
    key_addr = str(office_addr or "").strip()
    cp = _WARM_PLAN_CACHE
    use_c = bool(use_cache and key_addr and lat is None and lng is None)
    if use_c and cp.get("plan") and cp.get("addr") == key_addr and (now - float(cp.get("ts") or 0)) < 7 * 86400:
        return cp["plan"]
    center = None
    if lat is not None and lng is not None:
        try:
            center = {"lat": float(lat), "lng": float(lng), "source": "param"}
        except Exception:
            center = None
    if center is None and key_addr:
        try:
            g = _maps_geocode_kr(key_addr)
        except Exception:
            g = None
        if g:
            center = {"lat": float(g["lat"]), "lng": float(g["lng"]), "source": g.get("source") or "geocode"}
    if center is None:
        center = {"lat": 35.196113, "lng": 129.064294, "source": "default_sajik"}
    clat, clng = center["lat"], center["lng"]
    own = ""
    try:
        rev = _kakao_reverse_jibun(clat, clng)
        own = _sigungu_from_jibun((rev or {}).get("jibun") or "")
    except Exception:
        own = ""
    if not own and key_addr:
        own = _sigungu_from_jibun(key_addr)
    # 주변에 걸쳐 있는 시·군·구 — 3·7km 링 16표본 역지오코딩
    groups = {}
    for slat, slng in _nearby_ring_points(clat, clng):
        try:
            rv = _kakao_reverse_jibun(slat, slng)
        except Exception:
            rv = None
        sg = _sigungu_from_jibun((rv or {}).get("jibun") or "")
        if not sg:
            continue
        d = _haversine_m(clat, clng, slat, slng) or 0.0
        g = groups.setdefault(sg, {"name": sg, "lat_sum": 0.0, "lng_sum": 0.0, "n": 0, "min_m": d})
        g["lat_sum"] += slat
        g["lng_sum"] += slng
        g["n"] += 1
        g["min_m"] = min(g["min_m"], d)
    others = []
    for sg, g in groups.items():
        if own and sg == own:
            continue
        others.append({"name": sg, "lat": round(g["lat_sum"] / g["n"], 6),
                       "lng": round(g["lng_sum"] / g["n"], 6), "dist_m": int(round(g["min_m"]))})
    others.sort(key=lambda x: x["dist_m"])
    districts = [{"name": own or "사무소 주변", "lat": round(float(clat), 6), "lng": round(float(clng), 6), "dist_m": 0, "own": True}]
    for o in others[:5]:
        districts.append({"name": o["name"], "lat": o["lat"], "lng": o["lng"], "dist_m": o["dist_m"], "own": False})
    if len(districts) < 6:
        for slat, slng in _nearby_ring_points(clat, clng, radii_m=(1200,), bearings=8):
            if len(districts) >= 6:
                break
            if any(abs(d["lat"] - slat) < 0.001 and abs(d["lng"] - slng) < 0.001 for d in districts):
                continue
            districts.append({"name": f"{own or '사무소 주변'} 주변", "lat": round(slat, 6), "lng": round(slng, 6),
                              "dist_m": int(round(_haversine_m(clat, clng, slat, slng) or 0)), "own": False})
    kinds = list(types or NEARBY_WARM_TYPES)
    buckets = []
    seen = set()
    for d in districts:
        for kind in kinds:
            if kind not in FINTATE_NEARBY_TYPE:
                continue
            pt = FINTATE_NEARBY_TYPE[kind]
            bkey, bclat, bclng = _nb_cell_key(pt, d["lat"], d["lng"])
            if bkey in seen:
                continue
            seen.add(bkey)
            buckets.append({"key": bkey, "pt": pt, "prop_kind": kind, "district": d["name"],
                            "clat": bclat, "clng": bclng})
            if len(buckets) >= NEARBY_WARM_MAX_BUCKETS:
                break
        if len(buckets) >= NEARBY_WARM_MAX_BUCKETS:
            break
    plan = {"office_addr": key_addr, "center": center, "own_district": own, "districts": districts, "buckets": buckets}
    if use_c:
        try:
            cp.update({"addr": key_addr, "ts": now, "plan": plan})
        except Exception:
            pass
    return plan


def _warm_one_bucket(b, force=False):
    """버킷 하나 적재 — 셀 중심 750m dots + 셀 중심 기준 다거래 필지 30곳 거래. 20시간 이내 버킷은 건너뛴다."""
    t0 = time.time()
    key = b["key"]
    pt = b["pt"]
    district = b.get("district") or ""
    prop_kind = FINTATE_KIND_BY_TYPE.get(pt, "")
    rec, _layer = _nb_bucket_get(key)
    now = time.time()
    if rec is not None and not force and (now - float(rec.get("ts") or 0)) <= NEARBY_WARM_REFRESH_SEC:
        meta = (_nb_registry().get(key) or {})
        if not meta.get("core"):
            # 일반 조회가 먼저 만든 버킷 — 다시 받지 않고 core 로 승격만 한다
            saved = _nb_bucket_save(rec, is_core=True, region=district)
            return {"key": key, "pt": pt, "prop_kind": prop_kind, "district": district, "status": "fresh",
                    "promoted": bool(saved.get("saved")), "dots": len(rec.get("dots") or []),
                    "bundles": len(rec.get("bundles") or {}), "stored_bytes": int(saved.get("stored_bytes") or 0),
                    "ms": int(round((time.time() - t0) * 1000))}
        return {"key": key, "pt": pt, "prop_kind": prop_kind, "district": district, "status": "fresh",
                "dots": len(rec.get("dots") or []), "bundles": len(rec.get("bundles") or {}),
                "stored_bytes": int(meta.get("sb") or 0), "ms": int(round((time.time() - t0) * 1000))}
    dots, ok, _dms = _fintate_bbox_dots(pt, b["clat"], b["clng"], NEARBY_CACHE_FETCH_RADIUS_M)
    if not ok:
        return {"key": key, "pt": pt, "prop_kind": prop_kind, "district": district,
                "status": "failed", "reason": "dots_fetch", "ms": int(round((time.time() - t0) * 1000))}
    rec = {"v": NEARBY_CACHE_REC_V, "pt": pt, "key": key, "clat": round(float(b["clat"]), 6),
           "clng": round(float(b["clng"]), 6), "r": NEARBY_CACHE_FETCH_RADIUS_M, "ts": time.time(),
           "dots": dots, "bundles": {}}
    cand = []
    seen = set()
    for x in dots:
        pnu = x.get("pnu") or ""
        if not pnu or pnu in seen:
            continue
        if prop_kind == "상업·업무" and (x.get("structureType") or "") == "집합":
            continue
        try:
            if int(x.get("dealCount") or 0) <= 1:
                continue
        except Exception:
            continue
        d = _haversine_m(b["clat"], b["clng"], x.get("lat"), x.get("lon"))
        if d is None or d > FINTATE_NEARBY_RADIUS_M + 250:
            continue
        seen.add(pnu)
        cand.append((d, pnu))
    cand.sort(key=lambda t: t[0])
    pick = [p for _d, p in cand[:NEARBY_CACHE_BUNDLE_PICK]]
    live_ok = 0
    live_fail = 0
    from_cache = 0
    if pick:
        def _fetch_one(_p):
            _b, _ok, _src = _fintate_parcel_bundle_ex(_p)
            return _p, _b, _ok, _src
        try:
            with ThreadPoolExecutor(max_workers=NEARBY_CACHE_BUNDLE_WORKERS) as ex:
                results = list(ex.map(_fetch_one, pick))
        except Exception:
            results = []
        for _p, _b, _ok, _src in results:
            if _ok:
                if _src == "cache":
                    from_cache += 1
                else:
                    live_ok += 1
                rec["bundles"][_p] = _nb_prune_bundle(_b, prop_kind)
            else:
                live_fail += 1
    saved = _nb_bucket_save(rec, is_core=True, region=district)
    return {"key": key, "pt": pt, "prop_kind": prop_kind, "district": district,
            "status": "warmed" if saved.get("saved") else "save_failed",
            "reason": saved.get("reason") or "", "dots": len(dots), "bundles": len(rec["bundles"]),
            "bundles_live": live_ok, "bundles_cache": from_cache, "bundles_failed": live_fail,
            "stored_bytes": int(saved.get("stored_bytes") or 0), "raw_bytes": int(saved.get("raw_bytes") or 0),
            "ms": int(round((time.time() - t0) * 1000))}


def _warm_probe_lookup(q):
    """사전 적재 전/후 자가 조회 — 사용자 첫 조회와 같은 _lookup_pipeline(lazy) 코드 경로로 timings_ms 를 기록."""
    t0 = time.time()
    payload = None
    err = ""
    try:
        for kind, data in _lookup_pipeline(q, "http://127.0.0.1", lazy=True):
            if kind == "done":
                payload = data
            elif kind == "error":
                err = str((data or {}).get("error") or "error")
                break
    except Exception as e:  # noqa: BLE001
        err = type(e).__name__ + ": " + str(e)[:120]
    tm = (payload or {}).get("timings_ms") or {}
    keys = ("step1", "step2", "step3", "step4", "total", "eum", "building", "fintate_detail", "aug",
            "aug_early", "aug_early_kind", "aug_early_refined", "aug_early_overlap_ms", "aug_early_total_ms",
            "nearby_cache_hit", "nearby_cache_layer", "nearby_cache_bucket", "nearby_cache_ext_calls",
            "nearby_cache_bundles_live", "nearby_cache_size_kb", "nearby_cache_count", "nearby_cache_core_count",
            "eum_cache_hit", "pnu_cache_hit", "price_cache_hit")
    return {"addr": q, "ok": bool(payload and payload.get("ok")), "error": err,
            "ms": int(round((time.time() - t0) * 1000)),
            "prop_kind": (payload or {}).get("prop_kind") or "",
            "timings_ms": {k: tm.get(k) for k in keys if k in tm},
            "live": tm.get("live") or {},
            "partial_blocked": bool((payload or {}).get("partial_blocked")),
            "partial_sources": list((payload or {}).get("partial_sources") or [])}


def _warm_execute(st, plan, force=False, max_buckets=None, do_probes=True):
    buckets = list(plan.get("buckets") or [])
    limit = len(buckets) if not max_buckets else min(len(buckets), max(0, int(max_buckets)))
    try:
        if do_probes:
            pb = []
            for label, q in _WARM_PROBES_BEFORE:
                r = _warm_probe_lookup(q)
                r["label"] = label
                pb.append(r)
            with _WARM_STATE_LOCK:
                st["probes_before"] = pb
        waits = 0
        i = 0
        while i < limit:
            if _fintate_rate_limited():
                if waits < 3:
                    waits += 1
                    with _WARM_STATE_LOCK:
                        st["rate_limited"] = True
                        st["waiting_sec"] = FINTATE_BAN_SEC + 1
                    time.sleep(FINTATE_BAN_SEC + 1)
                    with _WARM_STATE_LOCK:
                        st.pop("waiting_sec", None)
                    continue
                with _WARM_STATE_LOCK:
                    st["rate_limited"] = True
                    st["error"] = "fintate_rate_limited"
                break
            r = _warm_one_bucket(buckets[i], force=force)
            with _WARM_STATE_LOCK:
                st["done"] = int(st.get("done") or 0) + 1
                if r.get("status") == "fresh":
                    st["fresh"] = int(st.get("fresh") or 0) + 1
                elif r.get("status") == "warmed":
                    st["warmed"] = int(st.get("warmed") or 0) + 1
                else:
                    st["failed"] = int(st.get("failed") or 0) + 1
                st.setdefault("items", []).append(r)
                st["cache"] = _nb_global_stats()
            i += 1
            if i < limit:
                time.sleep(NEARBY_WARM_PACE_SEC)
        if do_probes:
            pa = []
            for label, q in _WARM_PROBES_AFTER:
                r = _warm_probe_lookup(q)
                r["label"] = label
                pa.append(r)
            with _WARM_STATE_LOCK:
                st["probes_after"] = pa
    except Exception as e:  # noqa: BLE001
        with _WARM_STATE_LOCK:
            st["error"] = type(e).__name__ + ": " + str(e)[:160]
    finally:
        with _WARM_STATE_LOCK:
            st["running"] = False
            st["finished_at"] = time.time()
            st.pop("waiting_sec", None)
            st["cache"] = _nb_global_stats()
        try:
            app.logger.info("[nearby_warm] done=%s warmed=%s fresh=%s failed=%s rate_limited=%s cache=%s",
                            st.get("done"), st.get("warmed"), st.get("fresh"), st.get("failed"),
                            st.get("rate_limited"), json.dumps(st.get("cache") or {}, ensure_ascii=False))
        except Exception:
            pass


def _warm_office_from_db(conn=None):
    """활성 사용자(관리자 우선)의 사무소 주소 — 첫 지도 초기 위치(office_addr)와 같은 값."""
    rows = []
    try:
        if supabase_store.is_enabled():
            rows = supabase_store.list_office_addresses()
        else:
            c = conn or _get_listings_db()
            try:
                rows = [dict(r) for r in c.execute(
                    "SELECT id, role, status, office_addr FROM users WHERE status = 'active' "
                    "ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, id DESC").fetchall()]
            finally:
                if conn is None:
                    _close_db(c)
    except Exception:
        rows = []
    for r in rows:
        a = str((r or {}).get("office_addr") or "").strip()
        if a:
            # [2026.12.31.16] .62 2번 — office_addr 는 암호화 저장 → 복호화한 값으로 지오코딩(평문이면 그대로)
            return crypto_store.decrypt_text(a)
    return ""


def _warm_public_state():
    with _WARM_STATE_LOCK:
        st = dict(_WARM_STATE)
        st["items"] = list(st.get("items") or [])
        st["probes_before"] = list(st.get("probes_before") or [])
        st["probes_after"] = list(st.get("probes_after") or [])
        st["districts"] = list(st.get("districts") or [])
        st["cache"] = dict(st.get("cache") or {})
        st["center"] = dict(st.get("center") or {}) if isinstance(st.get("center"), dict) else st.get("center")
        st.pop("waiting_sec", None)
        return st


def _warm_start(office_addr="", lat=None, lng=None, force=False, max_buckets=None, types=None, trigger="api",
                do_probes=True, sync=False):
    global _WARM_STATE
    with _WARM_STATE_LOCK:
        if _WARM_STATE.get("running"):
            return _WARM_STATE
    addr = str(office_addr or "").strip()
    if lat is None or lng is None:
        if not addr:
            try:
                addr = _warm_office_from_db() or ""
            except Exception:
                addr = ""
        if not addr:
            addr = NEARBY_WARM_DEFAULT_ADDR
    plan = _nearby_core_plan(addr, lat=lat, lng=lng, types=types, use_cache=(lat is None and lng is None))
    st = {"running": True, "started_at": time.time(), "finished_at": 0.0, "office_addr": addr,
          "center": plan.get("center"), "own_district": plan.get("own_district") or "",
          "districts": [{"name": d["name"], "lat": d["lat"], "lng": d["lng"], "dist_m": d.get("dist_m", 0)}
                        for d in (plan.get("districts") or [])],
          "total": len(plan.get("buckets") or []), "done": 0, "fresh": 0, "warmed": 0, "failed": 0,
          "rate_limited": False, "items": [], "probes_before": [], "probes_after": [], "error": "",
          "trigger": trigger, "force": bool(force), "cache": _nb_global_stats()}
    _WARM_AUTO["last_try"] = time.time()
    with _WARM_STATE_LOCK:
        _WARM_STATE = st
    if sync:
        _warm_execute(st, plan, force=force, max_buckets=max_buckets, do_probes=do_probes)
        return st
    try:
        threading.Thread(target=_warm_execute, args=(st, plan),
                         kwargs={"force": force, "max_buckets": max_buckets, "do_probes": do_probes},
                         daemon=True, name="nearby-warm").start()
    except Exception as e:  # noqa: BLE001
        with _WARM_STATE_LOCK:
            st["running"] = False
            st["error"] = "thread_start_failed:" + type(e).__name__
    return st


def _warm_auth():
    """(ok, kind, err_response) — 관리자 세션 → CRON_SECRET 헤더 → 앱 내부 토큰(X-Warm-Token). 무인증은 그대로 401."""
    conn = _get_listings_db()
    try:
        u, err = _require_admin(conn)
    except Exception:
        u, err = None, (jsonify(ok=False, error="login_required", code="UNAUTH"), 401)
    finally:
        _close_db(conn)
    if u:
        return True, "admin", None
    try:
        sup = request.headers.get("X-Cron-Secret") or ""
        envsec = (os.environ.get("CRON_SECRET") or "").strip()
        if envsec and sup and hmac.compare_digest(str(sup), str(envsec)):
            return True, "cron_secret", None
        tok = str(_app_setting_get("warm_internal_token", "") or "")
        supt = request.headers.get("X-Warm-Token") or ""
        if tok and supt and hmac.compare_digest(str(supt), tok):
            return True, "warm_token", None
    except Exception:
        pass
    return False, "", err


def _nearby_autowarm_due():
    now = time.time()
    if now - float(_WARM_AUTO.get("last_try") or 0) < 6 * 3600:
        return False, None
    try:
        addr = _warm_office_from_db() or NEARBY_WARM_DEFAULT_ADDR
    except Exception:
        addr = NEARBY_WARM_DEFAULT_ADDR
    try:
        plan = _nearby_core_plan(addr)
    except Exception:
        return False, None
    buckets = plan.get("buckets") or []
    if not buckets:
        return False, plan
    try:
        reg = _nb_registry(force=True)
    except Exception:
        reg = {}
    missing = 0
    oldest = now
    for b in buckets:
        m = reg.get(b["key"])
        ts = float((m or {}).get("ts") or 0)
        oldest = min(oldest, ts)
        if not m or not m.get("core") or (now - ts) > NEARBY_WARM_REFRESH_SEC:
            missing += 1
    if missing <= 0:
        return False, plan
    hour = time.gmtime(now + 9 * 3600).tm_hour
    if not _WARM_AUTO.get("boot_checked"):
        return True, plan
    if 3 <= hour <= 7 or (now - oldest) > 28 * 3600:
        return True, plan
    return False, plan


def _nearby_autowarm_loop():
    try:
        time.sleep(float(os.environ.get("NEARBY_AUTOWARM_DELAY_SEC") or 75))
    except Exception:
        time.sleep(75)
    while True:
        try:
            due, _plan = _nearby_autowarm_due()
            if due and not _WARM_STATE.get("running"):
                _WARM_AUTO["boot_checked"] = True
                _warm_start(trigger="auto", do_probes=True)
                t_wait = time.time()
                while _WARM_STATE.get("running") and (time.time() - t_wait) < 900:
                    time.sleep(3)
            _WARM_AUTO["boot_checked"] = True
        except Exception:
            pass
        time.sleep(600)


@app.route("/api/admin/warm_nearby_cache", methods=["POST"])
def admin_warm_nearby_cache():
    """[2026.12.31.4] .50 — 주력 권역(사무소 기준 인접 시·군·구) 주변 실거래 사전 적재 시작.
    관리자 세션·CRON_SECRET(X-Cron-Secret)·앱 내부 토큰(X-Warm-Token) 중 하나만. 기본은 백그라운드 실행."""
    ok, kind, err = _warm_auth()
    if not ok:
        return err
    b = request.get_json(silent=True) or {}
    office_addr = str(b.get("office_addr") or "").strip()
    try:
        lat = _clean_coord(b.get("lat")) if b.get("lat") not in (None, "") else None
        lng = _clean_coord(b.get("lng")) if b.get("lng") not in (None, "") else None
    except Exception:
        lat, lng = None, None
    force = _setting_truthy(b.get("force")) if "force" in b else False
    try:
        max_buckets = _clean_int(b.get("max_buckets")) if b.get("max_buckets") not in (None, "") else None
    except Exception:
        max_buckets = None
    types = b.get("types") if isinstance(b.get("types"), list) else None
    sync = _setting_truthy(b.get("sync")) if "sync" in b else False
    do_probes = True if "probes" not in b else _setting_truthy(b.get("probes"))
    st = _warm_start(office_addr=office_addr, lat=lat, lng=lng, force=force, max_buckets=max_buckets, types=types,
                     trigger="api:" + kind, do_probes=do_probes, sync=sync)
    return jsonify(ok=True, started=bool(st.get("running")), warm=_warm_public_state())


@app.route("/api/admin/warm_nearby_cache/status", methods=["GET"])
def admin_warm_nearby_cache_status():
    ok, _kind, err = _warm_auth()
    if not ok:
        return err
    return jsonify(ok=True, warm=_warm_public_state(), cache=_nb_global_stats())


@app.post("/api/admin/warm_nearby_cache/token")
def admin_warm_nearby_cache_token():
    """관리자 전용 — 스케줄러용 내부 토큰 발급/회전(app_settings warm_internal_token). 응답은 관리자 세션에만."""
    conn = _get_listings_db()
    try:
        _admin, err = _require_admin(conn)
        if err:
            return err
    finally:
        _close_db(conn)
    tok = secrets.token_urlsafe(24)
    if not _app_setting_set("warm_internal_token", tok):
        return jsonify(ok=False, error="토큰을 저장하지 못했습니다."), 500
    try:
        _APP_SETTINGS_CACHE.pop("warm_internal_token", None)
    except Exception:
        pass
    return jsonify(ok=True, token=tok, header="X-Warm-Token")


@app.get("/api/nearby_cache_diag")
def nearby_cache_diag():
    """[2026.12.31.4] .50 — 주변 실거래 버킷 캐시 공개 진단(읽기 전용·개인정보 없음).
    버킷 수·용량·주력 권역 적재 상태·대표 지번 자가 조회 수치만 돌려준다(무인증 허용, /api/ocr_diag 와 같은 공개 진단)."""
    reg = _nb_registry()
    now = time.time()
    buckets = []
    for k, m in sorted(reg.items(), key=lambda kv: (0 if kv[1].get("core") else 1, str(kv[0]))):
        buckets.append({"key": k, "core": bool(m.get("core")), "region": m.get("rg") or "",
                        "age_sec": int(max(0, now - float(m.get("ts") or 0))),
                        "size_kb": round(int(m.get("sb") or 0) / 1024.0, 1),
                        "raw_kb": round(int(m.get("rb") or 0) / 1024.0, 1)})
    try:
        backend = ("supabase:" + supabase_store.nearby_cache_backend()) if supabase_store.is_enabled() else "local"
    except Exception:
        backend = "unknown"
    return jsonify(ok=True, version=APP_VERSION, backend=backend,
                   cache=dict(_nb_global_stats(), max_buckets=NEARBY_CACHE_MAX_BUCKETS, core_max=NEARBY_CACHE_CORE_MAX,
                              max_bytes=NEARBY_CACHE_MAX_BYTES, ttl_sec=NEARBY_CACHE_TTL_SEC,
                              cell={"lat": NEARBY_CACHE_CELL_LAT, "lng": NEARBY_CACHE_CELL_LNG,
                                    "fetch_radius_m": NEARBY_CACHE_FETCH_RADIUS_M}),
                   long_cache=_lc_public_diag(),
                   warm=_warm_public_state(), buckets=buckets)


def _lc_public_diag():
    """[2026.12.31.5] .51 — 11번: 장기 캐시(토지이음·공시지가·좌표/필지경계) 공개 진단값(개인정보·payload 없음)."""
    try:
        backend = ("supabase:" + supabase_store.long_cache_backend()) if supabase_store.is_enabled() else "local"
    except Exception:
        backend = "unknown"
    return dict(_lc_global_stats(), backend=backend, hits=_lc_hits_snapshot(),
                max_items=LONG_CACHE_MAX_ITEMS, max_bytes=LONG_CACHE_MAX_BYTES, ttl_sec=LONG_CACHE_TTL_SEC)


@app.get("/api/long_cache_diag")
def long_cache_diag():
    """[2026.12.31.5] .51 — 11번: 30일 장기 캐시(토지이음·공시지가·좌표/필지경계) 읽기 전용 공개 진단."""
    reg = _lc_registry()
    now = time.time()
    kinds = {}
    for k, m in reg.items():
        kd = str(k).split(":", 1)[0]
        b = kinds.setdefault(kd, {"count": 0, "size_kb": 0.0, "max_age_sec": 0})
        b["count"] += 1
        b["size_kb"] = round(b["size_kb"] + int(m.get("sb") or 0) / 1024.0, 1)
        b["max_age_sec"] = max(b["max_age_sec"], int(max(0, now - float(m.get("ts") or 0))))
    return jsonify(ok=True, version=APP_VERSION, long_cache=_lc_public_diag(), kinds=kinds)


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
        return jsonify(ok=True, user=_public_user(conn, updated))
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
            auth_db.delete_user_identities(conn, uid)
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


# ── [2026.12.27.15] 중개사무소 색인 상태 15초 캐시 — COUNT(*) 풀스캔을 자동완성 응답에서 뗀다 ──
_BROKER_STATUS_CACHE = {"ts": 0.0, "val": None}
_BROKER_STATUS_LOCK = threading.Lock()


def _broker_status_cached(ttl: float = 15.0):
    import broker_index
    now = time.time()
    with _BROKER_STATUS_LOCK:
        if _BROKER_STATUS_CACHE["val"] is not None and (now - _BROKER_STATUS_CACHE["ts"]) < ttl:
            return dict(_BROKER_STATUS_CACHE["val"])
    st = broker_index.status()
    with _BROKER_STATUS_LOCK:
        _BROKER_STATUS_CACHE["ts"] = time.time()
        _BROKER_STATUS_CACHE["val"] = dict(st)
    return dict(st)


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
        timeout=6,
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


# ── [2026.12.27.14] 중개사무소 검색 인메모리 캐시 (TTL 10분 · 최대 500건) ──────────────
BROKER_SEARCH_CACHE_TTL_SEC = 600
BROKER_SEARCH_CACHE_MAX = 500
_BROKER_SEARCH_CACHE = collections.OrderedDict()
_BROKER_SEARCH_LOCK = threading.Lock()


def _broker_cache_get(key):
    now = time.time()
    with _BROKER_SEARCH_LOCK:
        hit = _BROKER_SEARCH_CACHE.get(key)
        if not hit:
            return None
        ts, payload = hit
        if now - ts > BROKER_SEARCH_CACHE_TTL_SEC:
            _BROKER_SEARCH_CACHE.pop(key, None)
            return None
        _BROKER_SEARCH_CACHE.move_to_end(key)
        return payload


def _broker_cache_put(key, payload):
    with _BROKER_SEARCH_LOCK:
        _BROKER_SEARCH_CACHE[key] = (time.time(), payload)
        _BROKER_SEARCH_CACHE.move_to_end(key)
        while len(_BROKER_SEARCH_CACHE) > BROKER_SEARCH_CACHE_MAX:
            _BROKER_SEARCH_CACHE.popitem(last=False)


@app.get("/api/broker_suggest")
def api_broker_suggest():
    """[2026.12.27.15] 초고속 자동완성 — 로컬 FTS5 bigram 색인만 즉시 조회(느린 data.go.kr live 폴백 절대 금지)."""
    import broker_index
    t0 = time.time()
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify({"ok": True, "items": [], "source": "empty", "fallback_blocked": True, "index": _broker_status_cached()})
    ck = "suggest:" + q
    hit = _broker_cache_get(ck)
    if hit is not None:
        return jsonify({"ok": True, "items": hit, "source": "vworld" if hit else "empty", "cached": True,
                        "fallback_blocked": True, "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})
    items = broker_index.search(q, limit=15, include_agents=False)
    # [2026.12.27.14] 색인 준비 중(빈 결과)은 캐시하지 않는다 — 색인이 준비되면 바로 보이게.
    if items:
        _broker_cache_put(ck, items)
    return jsonify({"ok": True, "items": items, "source": "vworld" if items else "empty", "cached": False,
                    "fallback_blocked": True, "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})


@app.get("/api/broker_search")
def api_broker_search():
    """공인중개사 사무소 + 개공/소공/보조원 검색 (브이월드 전국 105,740개 사무소 + 177,976명 종사자).
    [2026.12.27.15] 로컬 FTS5 색인 우선 → 로컬 0건일 때만 data.go.kr live 폴백."""
    import re
    import broker_index
    t0 = time.time()
    q = (request.args.get("q") or "").strip()
    live_only = request.args.get("live") == "1"
    if not q:
        return jsonify({"ok": False, "error": "검색어(사무소명, 대표자명, 소공·보조원명, 등록번호)를 입력해 주세요."}), 400
    ck = "search:" + ("live:" if live_only else "idx:") + q
    hit = _broker_cache_get(ck)
    if hit is not None:
        return jsonify({"ok": True, "items": hit.get("items") or [], "source": hit.get("source") or "vworld", "cached": True,
                        "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})
    try:
        is_reg = bool(re.search(r"\d{4,}-\d{2,}-\d{2,}", q) or re.match(r"^[가-힣A-Za-z]?\d{3,}-\d{2,}", q))
        if is_reg:
            one = broker_index.get_office(q)
            if one:
                _broker_cache_put(ck, {"items": [one], "source": "vworld"})
                return jsonify({"ok": True, "items": [one], "source": "vworld", "cached": False,
                                "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})

        idx_items = broker_index.search(q, limit=(10 if live_only else 20), include_agents=True)
        if idx_items:
            _broker_cache_put(ck, {"items": idx_items, "source": "vworld"})
            return jsonify({"ok": True, "items": idx_items, "source": "vworld", "cached": False,
                            "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})

        # Fallback: data.go.kr live API — 로컬 색인 0건일 때만(수동 검색 전용, 자동완성은 호출하지 않는다)
        api_key = (os.environ.get("DATA_GO_KR_KEY") or "").strip()
        if not api_key:
            return jsonify({"ok": True, "items": [], "source": "vworld", "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})
        if is_reg:
            items = _live_broker_query(api_key, {"estblRegNo": q})
            src_live = "live"
        else:
            # [2026.12.27.14] 사무소명·대표자명 실시간 조회를 병렬로 보내고 결과를 합친다(순차 2회 → 1회 왕복).
            items = []
            seen_reg = set()
            with ThreadPoolExecutor(max_workers=2) as ex:
                futs = [
                    ex.submit(_live_broker_query, api_key, {"medOfficeNm": q}),
                    ex.submit(_live_broker_query, api_key, {"rprsvNm": q}),
                ]
                for f in futs:
                    try:
                        got = f.result(timeout=8) or []
                    except Exception:
                        got = []
                    for it in got:
                        rn = str(it.get("reg_no") or "")
                        if rn and rn in seen_reg:
                            continue
                        if rn:
                            seen_reg.add(rn)
                        items.append(it)
            src_live = "live"
        if items:
            _broker_cache_put(ck, {"items": items, "source": src_live})
        return jsonify({"ok": True, "items": items, "source": src_live, "cached": False,
                        "ms": round((time.time() - t0) * 1000, 1), "index": _broker_status_cached()})
    except Exception as e:
        return jsonify({"ok": False, "error": f"사무소 조회 중 오류: {e}", "items": []}), 200


@app.get("/api/quick_parcel")
def quick_parcel():
    """Fast geocode (or reverse lat/lng) + VWorld parcel boundary lookup (no heavy /api/lookup).

    [2027.01.02.6] .93 1번 — 지도 클릭(좌표)이면 브이월드 연속지적도 POINT 조회로 그 좌표가 들어간 필지(PNU·지번)를
    먼저 판정하고, 키 없음·무응답·오류·0건일 때만 카카오 coord2address 로 폴백한다(_resolve_point_parcel)."""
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
    res = _resolve_point_parcel(lat, lng, request.host_url)
    pnu = res.get("pnu") or ""
    jibun = res.get("jibun") or ""
    if res.get("addr"):
        addr = res["addr"]
    polygons = res.get("polygons") or []
    return jsonify(ok=True, address=addr, lat=lat, lng=lng, pnu=pnu, jibun=jibun, polygons=polygons, source=src,
                   parcel_source=res.get("source") or "")


# ── [2027.01.02.6] .93 1번 — 좌표 → 필지 판정 (브이월드 연속지적도 POINT 1순위 · 카카오 coord2address 폴백) ──
PARCEL_POINT_TIMEOUT_SEC = 2.2      # 지도 클릭 좌표 판정 예산(빠른 응답 우선)
PARCEL_POLY_TIMEOUT_SEC = 6.0       # 조회 파이프라인의 필지 경계 폴리곤 예산
_POINT_PARCEL_CACHE = collections.OrderedDict()
_POINT_PARCEL_CACHE_LOCK = threading.Lock()
_POINT_PARCEL_CACHE_MAX = 512
_POINT_PARCEL_CACHE_TTL = 30 * 86400


def _point_parcel_key(lat, lng):
    """좌표 캐시 키 — 소수 5자리(약 1m) 반올림. 같은 자리를 다시 클릭하면 외부 호출 0."""
    try:
        return f"{round(float(lat), 5):.5f},{round(float(lng), 5):.5f}"
    except Exception:
        return ""


def _point_parcel_cache_get(key):
    if not key:
        return None
    now = time.time()
    with _POINT_PARCEL_CACHE_LOCK:
        hit = _POINT_PARCEL_CACHE.get(key)
        if not hit:
            return None
        if now - float(hit.get("ts") or 0) > _POINT_PARCEL_CACHE_TTL:
            _POINT_PARCEL_CACHE.pop(key, None)
            return None
        _POINT_PARCEL_CACHE.move_to_end(key)
        try:
            return json.loads(json.dumps(hit.get("payload") or {}, ensure_ascii=False))
        except Exception:
            return None


def _point_parcel_cache_put(key, payload):
    """성공한 응답(PNU·지번·주소 중 하나라도 있음)만 캐시. 실패·빈 응답은 저장하지 않는다."""
    if not key or not isinstance(payload, dict):
        return
    if not (payload.get("pnu") or payload.get("jibun") or payload.get("addr")):
        return
    with _POINT_PARCEL_CACHE_LOCK:
        _POINT_PARCEL_CACHE[key] = {"ts": time.time(), "payload": payload}
        _POINT_PARCEL_CACHE.move_to_end(key)
        while len(_POINT_PARCEL_CACHE) > _POINT_PARCEL_CACHE_MAX:
            _POINT_PARCEL_CACHE.popitem(last=False)


def _vworld_parcel_at(lat, lng, host_url="", timeout=PARCEL_POINT_TIMEOUT_SEC):
    """[2026.12.27.11] 좌표가 속한 연속지적도 필지(pnu·jibun·addr·polygons). VWorld 키 없거나 실패면 빈 값.
    [2027.01.02.6] .93 1번 — 클릭 좌표 판정 1순위(기본 타임아웃 2.2초) · 좌표 캐시(30일·512개) · source 표시.
    /api/quick_parcel 과 /api/lookup_stream ①단계가 같이 쓴다."""
    out = {"pnu": "", "jibun": "", "addr": "", "polygons": [], "source": ""}
    key = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if not key:
        return out
    ckey = _point_parcel_key(lat, lng)
    hit = _point_parcel_cache_get(ckey)
    if hit:
        return hit
    try:
        domain = _vworld_domain(host_url)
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
            timeout=timeout,
        )
        if r.status_code == 200:
            d = r.json()
            resp_obj = d.get("response") if isinstance(d, dict) else None
            if (resp_obj or {}).get("status") == "OK":
                feats = (((resp_obj.get("result") or {}).get("featureCollection") or {}).get("features")) or []
                if feats:
                    feat = feats[0]
                    props = feat.get("properties") or {}
                    out["pnu"] = str(props.get("pnu") or "")
                    out["jibun"] = str(props.get("jibun") or "")
                    out["addr"] = str(props.get("addr") or "")
                    out["polygons"] = _geojson_polygons_to_latlng(feat.get("geometry"))
                    if out["pnu"] or out["jibun"] or out["addr"]:
                        out["source"] = "vworld"
                        _point_parcel_cache_put(ckey, out)
    except Exception:
        pass
    return out


def _resolve_point_parcel(lat, lng, host_url="", timeout=PARCEL_POINT_TIMEOUT_SEC):
    """[2027.01.02.6] .93 1번 — 지도 클릭 좌표가 들어간 필지를 판정하는 단일 헬퍼.
    1순위: 브이월드 연속지적도 LP_PA_CBND_BUBUN(geomFilter=POINT(lng lat)) — 클릭 좌표가 실제로 들어간 필지 폴리곤의 PNU·지번.
    브이월드 키 미설정·응답 없음(타임아웃)·오류·0건일 때만 기존 카카오 coord2address 로 즉시 폴백한다.
    (카카오 coord2address 는 같은 건물·부속필지 묶음에서 대표 지번만 돌려줘 사직동 93-39 → 93-6 처럼 어긋날 수 있다.)"""
    vw = _vworld_parcel_at(lat, lng, host_url, timeout=timeout)
    if vw.get("pnu") or vw.get("jibun") or vw.get("addr"):
        return {"pnu": vw.get("pnu") or "", "jibun": vw.get("jibun") or "", "addr": vw.get("addr") or "",
                "polygons": vw.get("polygons") or [], "source": "vworld"}
    rev = _kakao_reverse_jibun(lat, lng) or {}
    jb_full = str(rev.get("jibun") or "").strip()
    if jb_full:
        return {"pnu": str(rev.get("pnu") or ""), "jibun": extract_jibun(jb_full) or "", "addr": jb_full,
                "polygons": [], "source": "kakao", "road": str(rev.get("road") or "")}
    return {"pnu": "", "jibun": "", "addr": "", "polygons": [], "source": ""}


# ── [2026.12.27.15] 토지소유정보 (브이월드 국가중점 API getPossessionAttr) ──────────────
LAND_OWNERSHIP_TTL_SEC = 30 * 86400
LAND_OWNERSHIP_EMPTY_TTL_SEC = 6 * 3600


def _vworld_domain(host_url=""):
    domain = (
        os.environ.get("VWORLD_DOMAIN")
        or (host_url or "").rstrip("/")
        or "https://port-0-bibi-map-web-my178dkee9a4d1e2.sel3.cloudtype.app"
    ).strip()
    if domain.startswith("http://") and ".cloudtype.app" in domain:
        domain = "https://" + domain[len("http://"):]
    return domain


def _landown_walk_fields(obj, depth=0):
    """응답 JSON에서 소유정보 목록(field 배열)을 방어적으로 찾는다(응답 래퍼 구조가 바뀌어도 동작)."""
    if depth > 6 or obj is None:
        return None
    if isinstance(obj, list):
        for x in obj:
            got = _landown_walk_fields(x, depth + 1)
            if got is not None:
                return got
        return None
    if not isinstance(obj, dict):
        return None
    for k in ("field", "fields", "items", "item", "resultList"):
        v = obj.get(k)
        if isinstance(v, list) and v and isinstance(v[0], dict):
            if any(kk in v[0] for kk in ("posesnSeCodeNm", "posesnSeCode", "ownshipChgCauseCodeNm", "ownshipChgDe", "cnrsPsnCo", "pnu", "lndcgrCodeNm")):
                return v
        if isinstance(v, dict):
            got = _landown_walk_fields(v, depth + 1)
            if got is not None:
                return got
    for k, v in obj.items():
        if k in ("field", "fields", "items", "item", "resultList"):
            continue
        if isinstance(v, (dict, list)):
            got = _landown_walk_fields(v, depth + 1)
            if got is not None:
                return got
    return None


def _landown_fmt_date(raw):
    s = str(raw or "").strip()
    if not s:
        return ""
    digits = re.sub(r"[^0-9]", "", s)
    if len(digits) == 8:
        return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"
    if len(digits) == 4 and digits.isdigit():
        return digits
    return s


def _landown_latest_rows(rows):
    """[2027.01.02.7] .94 5번 — 같은 공유인일련번호(공유자)의 변동 이력이 여러 줄로 내려오면
    가장 최근 변동(소유권변동일자 → 기준일) 1줄만 남긴다(공유지연명부 = 공유자별 최신 1행).
    공유인일련번호가 빈 줄은 서로 다른 소유자일 수 있어 그대로 둔다."""
    out, idx = [], {}
    for i, r in enumerate(rows or []):
        sn = str((r or {}).get("공유인일련번호") or "").strip()
        if not sn:
            out.append(r)
            continue
        if sn not in idx:
            idx[sn] = len(out)
            out.append(r)
            continue
        slot = idx[sn]
        cur = out[slot]
        da = re.sub(r"\D", "", str(r.get("소유권변동일자") or ""))
        db = re.sub(r"\D", "", str(cur.get("소유권변동일자") or ""))
        ka = (da, re.sub(r"\D", "", str(r.get("기준일") or "")))
        kb = (db, re.sub(r"\D", "", str(cur.get("기준일") or "")))
        if ka >= kb:
            out[slot] = r
    return out


def _landown_classify(owner_kind):
    """소유구분 문자열 → 공공(국·공유지) / 개인 / 법인 / 기타 판별."""
    s = str(owner_kind or "").replace(" ", "")
    if not s:
        return {"is_public": None, "owner_class": "unknown", "label": ""}
    pub_keys = ("국유", "국가", "정부", "공유", "시도유지", "시·도유지", "시군구유", "시·군·구유", "구유", "군유", "도유", "지자체", "공공", "한국토지주택공사", "LH", "한국도로공사")
    if any(k in s for k in pub_keys):
        return {"is_public": True, "owner_class": "public", "label": f"{s} · 국·공유지"}
    if "개인" in s:
        return {"is_public": False, "owner_class": "private", "label": f"{s} · 사유지"}
    if any(k in s for k in ("법인", "종교", "학교", "사단", "재단", "회사", "단체")):
        return {"is_public": False, "owner_class": "corporate", "label": f"{s} · 민간(법인·단체)"}
    if "외국" in s:
        return {"is_public": False, "owner_class": "foreign", "label": s}
    return {"is_public": False, "owner_class": "other", "label": s}


def _vworld_land_ownership(pnu, host_url="", jimok=""):
    """[2026.12.27.15] 토지소유정보 — 소유구분·소유권변동일자·변동원인·공유인수·거주지구분.
    개인 실명 등 개인정보는 API가 제공하지 않는다. 실패·키누락·timeout 시에도 예외를 밖으로 내지 않는다."""
    pnu = str(pnu or "").strip()
    out = {"available": False, "pnu": pnu, "reason": ""}
    if len(pnu) != 19 or not pnu.isdigit():
        out["reason"] = "no_pnu"
        return out
    key = f"landown:v3:{pnu}"  # [2027.01.02.7] .94 5번 — 공유자별 최신 1행 정리(중복 변동 이력 제거)로 캐시 키 버전업(v2 → v3)
    hit = _cache_read(key, LAND_OWNERSHIP_TTL_SEC)
    if isinstance(hit, dict) and hit.get("available"):
        return hit
    ehit = _cache_read(key + ":empty", LAND_OWNERSHIP_EMPTY_TTL_SEC)
    if isinstance(ehit, dict):
        return ehit
    vkey = (os.environ.get("VWORLD_API_KEY") or "").strip()
    if not vkey:
        out["reason"] = "no_key"
        return out
    try:
        domain = _vworld_domain(host_url)
        r = requests.get(
            "https://api.vworld.kr/ned/data/getPossessionAttr",
            params={
                "key": vkey,
                "domain": domain,
                "pnu": pnu,
                "format": "json",
                "numOfRows": "20",
                "pageNo": "1",
            },
            headers={"Referer": domain + "/", "User-Agent": "Mozilla/5.0", "Accept": "application/json"},
            timeout=6,
        )
        if r.status_code != 200:
            out["reason"] = f"http_{r.status_code}"
            return out
        try:
            data = r.json()
        except Exception:
            out["reason"] = "bad_json"
            return out
        fields = _landown_walk_fields(data)
        if not fields:
            res_code = ""
            try:
                res_code = str(((data.get("response") or {}).get("status")) or data.get("resultCode") or "")
            except Exception:
                pass
            if res_code and res_code not in ("OK", "00", "0", "NORMAL_CODE"):
                out["reason"] = "api_" + res_code[:20]
            else:
                out["reason"] = "empty"
                _cache_write(key + ":empty", out)  # 빈 응답은 6시간만 캐시
            return out
        rows = []
        for f in fields:
            if not isinstance(f, dict):
                continue
            rows.append({
                "소유구분": str(f.get("posesnSeCodeNm") or "").strip(),
                "소유권변동일자": _landown_fmt_date(f.get("ownshipChgDe")),
                "소유권변동원인": str(f.get("ownshipChgCauseCodeNm") or "").strip(),
                "공유인수": str(f.get("cnrsPsnCo") if f.get("cnrsPsnCo") is not None else "").strip(),
                "거주지구분": str(f.get("resdncSeCodeNm") or "").strip(),
                "국가기관구분": str(f.get("nationInsttSeCodeNm") or "").strip(),
                "공유인일련번호": str(f.get("cnrsPsnSn") or "").strip(),
                "지목": str(f.get("lndcgrCodeNm") or "").strip(),
                "면적": str(f.get("ndpclAr") if f.get("ndpclAr") is not None else "").strip(),
                "대장구분": str(f.get("regstrSeCodeNm") or "").strip(),
                "기준일": _landown_fmt_date(f.get("lastUpdtDt")),
            })
        rows = _landown_latest_rows(rows)
        first = rows[0]
        owner_kind = first["소유구분"]
        cls = _landown_classify(owner_kind)
        cnrs_list = []
        try:
            cnrs_list = sorted({int(float(x["공유인수"])) for x in rows if str(x.get("공유인수") or "").strip() not in ("",) and float(x["공유인수"]) > 0})
        except Exception:
            cnrs_list = []
        # [2026.12.28.1] 브이월드는 공유지분을 줄마다 따로 내려주면서 각 줄 공유인수는 1로 줄 수 있다
        # (예: 사직동 98-8 — row_count 2, 각 공유인수 "1"). 줄 수(row_count)를 반드시 반영한다.
        row_n = len(rows)
        cnrs_n = max(max(cnrs_list or [0]), row_n if row_n > 1 else 0)
        out = {
            "available": True,
            "pnu": pnu,
            "source": "VWorld 국가중점 API getPossessionAttr (국토교통부 토지소유정보)",
            "소유구분": owner_kind,
            "소유권변동일자": first["소유권변동일자"],
            "소유권변동원인": first["소유권변동원인"],
            "공유인수": first["공유인수"] or (str(cnrs_n) if cnrs_n else "0"),
            "공유인수합계": cnrs_n,
            "거주지구분": first["거주지구분"],
            "국가기관구분": first["국가기관구분"],
            "지목": first["지목"],
            "면적": first["면적"],
            "대장구분": first["대장구분"],
            "기준일": first["기준일"],
            "is_public": cls["is_public"],
            "owner_class": cls["owner_class"],
            "owner_label": cls["label"],
            "rows": rows[:20],
            "row_count": len(rows),
            "identity_note": "개인 실명은 공개되지 않습니다(토지소유정보 API).",
        }
        _cache_write(key, out)
        return out
    except requests.Timeout:
        out["reason"] = "timeout"
        return out
    except Exception as e:
        out["reason"] = "error:" + str(e)[:60]
        return out


def _road_owner_note(jimok, ownership):
    """지목이 도로인 필지: 개인 사도 vs 국·공유지 판별 안내(토지소유정보 기반)."""
    jk = str(jimok or "").strip()
    if jk not in ("도로", "도") and not jk.startswith("도로"):
        return None
    if not isinstance(ownership, dict) or not ownership.get("available"):
        return {"kind": "road", "verdict": "unknown", "text": "지목이 도로인 필지 — 토지소유정보를 불러오지 못해 국·공유지/개인 사도 여부는 확인하지 못했습니다."}
    cls = ownership.get("owner_class")
    owner = ownership.get("소유구분") or "-"
    if ownership.get("is_public") is True:
        return {"kind": "road", "verdict": "public", "owner": owner, "text": f"국·공유지(소유구분: {owner}) — 개인 사도가 아닌 공공 도로로 보입니다."}
    if cls in ("private", "corporate", "foreign", "other"):
        return {"kind": "road", "verdict": "private", "owner": owner, "text": f"개인/민간 소유(소유구분: {owner}) — 개인 사도(사유 도로)일 수 있어 통행권·진입로 확인이 필요합니다."}
    return {"kind": "road", "verdict": "unknown", "owner": owner, "text": f"소유구분 {owner} — 도로 통행권 확인이 필요합니다."}


@app.get("/api/land_ownership")
def api_land_ownership():
    """[2026.12.27.15] 토지소유정보 단독 조회(선택 · /api/lookup 실패 시 보완용)."""
    pnu = (request.args.get("pnu") or "").strip()
    if len(pnu) != 19 or not pnu.isdigit():
        return jsonify({"ok": False, "error": "PNU(19자리)가 필요합니다."}), 400
    o = _vworld_land_ownership(pnu, request.host_url)
    return jsonify({"ok": True, "pnu": pnu, "ownership": o, "road_ownership": _road_owner_note(request.args.get("jimok") or "", o)})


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
        # [2026.12.31.19] .65 — Supabase 모드에서 _get_listings_db() 는 None 을 돌려준다(연결 객체 없음).
        #   conn.close() 를 직접 부르면 AttributeError → HTTP 500(미로그인 401 이어야 할 요청이 500). _close_db 로 안전하게 닫는다.
        _close_db(conn)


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
        vals_enc = crypto_store.encrypt_user_payload(vals)
        if supabase_store.is_enabled():
            row = supabase_store.update_user_fields(u["id"], vals)
        else:
            conn.execute(
                "UPDATE users SET office_name=?, broker_name=?, reg_no=?, office_addr=?, office_phone=? WHERE id=?",
                (vals_enc["office_name"], vals_enc["broker_name"], vals_enc["reg_no"], vals_enc["office_addr"], vals_enc["office_phone"], u["id"]),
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
                user=_public_user(conn, u),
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
            user=_public_user(conn, u),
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
        # [2026.12.31.16] .62 2번 — private_memo · owner_info/buyer_tenant_info 성명·연락처 암호화 저장
        payload = crypto_store.encrypt_listing_payload(payload)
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
            # [2026.12.31.9] .55 3번 — 거래완료 매물도 '매수(임차인) 정보'(extra_json.buyer_tenant_info)만은 저장 허용
            #   (만기·재계약 연락용 · 그 밖의 필드가 하나라도 섞이면 기존처럼 403)
            if set(b.keys()) == {"buyer_tenant_info"}:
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
                _bt = _clean_contact_info(b.get("buyer_tenant_info"))
                if _bt:
                    old_ex["buyer_tenant_info"] = _bt
                else:
                    old_ex.pop("buyer_tenant_info", None)
                patch_bt = {"extra_json": crypto_store.encrypt_extra_json(json.dumps(old_ex, ensure_ascii=False)), "updated_at": _now_iso()}
                if supabase_store.is_enabled():
                    updated = supabase_store.update_listing(lid, patch_bt)
                    return jsonify(ok=True, listing=updated)
                conn.execute(
                    "UPDATE listings SET extra_json=?, updated_at=? WHERE id=?",
                    (patch_bt["extra_json"], patch_bt["updated_at"], lid),
                )
                conn.commit()
                row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
                return jsonify(ok=True, listing=_row_to_listing(row))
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
                    "extra_json": crypto_store.encrypt_extra_json(json.dumps(old_ex, ensure_ascii=False)),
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
            "private_memo": crypto_store.encrypt_text(str(b.get("private_memo") if "private_memo" in b else old["private_memo"]).strip()),
            "extra_json": crypto_store.encrypt_extra_json(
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


# 등기부 PDF OCR·파싱·비동기 작업 상태(_REGISTRY_JOBS) 헬퍼는 ocr.py (2026.12.27.4 1단계 분리)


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
        slots_del = ex.pop("registry_slots", None)
        ex.pop("registry_slot", None)
        if supabase_store.is_enabled():
            del_paths = set()
            if isinstance(prev, dict) and prev.get("file_path"):
                del_paths.add(prev.get("file_path"))
            if isinstance(slots_del, dict):
                for s in slots_del.values():
                    if isinstance(s, dict) and s.get("file_path"):
                        del_paths.add(s.get("file_path"))
            for pth in del_paths:
                supabase_store.delete_listing_registry(pth)
        ex_str = crypto_store.encrypt_extra_json(json.dumps(ex, ensure_ascii=False))
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _now_iso()})
            return jsonify(ok=True, registry=None, listing=updated)
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return jsonify(ok=True, registry=None, listing=_row_to_listing(row))
    finally:
        _close_db(conn)


# ── [2026.12.29.6] 📥 엑셀·CSV 매물 일괄 불러오기 — 파일 파싱(/api/listings/import_parse) + 일괄 저장(/api/listings/bulk_import) ──
IMPORT_MAX_ROWS = 500


def _import_parse_csv(raw: bytes):
    """CSV 바이트 → (headers, rows). UTF-8(BOM 포함)/CP949(EUC-KR) 자동 감지."""
    text = None
    for enc in ("utf-8-sig", "utf-8", "cp949", "euc-kr"):
        try:
            text = raw.decode(enc)
            break
        except Exception:
            continue
    if text is None:
        text = raw.decode("utf-8", "replace")
    import csv as _csv
    import io as _io
    head_line = (text.split("\n", 1)[0] if text else "")
    delim = "\t" if ("\t" in head_line and "," not in head_line) else ","
    reader = _csv.reader(_io.StringIO(text), delimiter=delim)
    rows = []
    for r in reader:
        rows.append([str(c or "").strip() for c in r])
    while rows and not any(str(c).strip() for c in rows[-1]):
        rows.pop()
    if not rows:
        return [], []
    headers = rows[0]
    body = rows[1:]
    return headers, body


def _import_parse_xlsx(raw: bytes):
    """XLSX(zip+xml) 경량 파서 — 추가 패키지 없이 첫 번째 시트를 읽는다. (headers, rows)"""
    import io as _io
    import zipfile
    import xml.etree.ElementTree as _ET

    zf = zipfile.ZipFile(_io.BytesIO(raw))
    names = set(zf.namelist())
    shared = []
    if "xl/sharedStrings.xml" in names:
        sroot = _ET.fromstring(zf.read("xl/sharedStrings.xml"))
        for si in sroot:
            if not si.tag.endswith("}si"):
                continue
            shared.append("".join((t.text or "") for t in si.iter() if t.tag.endswith("}t")))
    sheet_path = "xl/worksheets/sheet1.xml"
    try:
        wb = _ET.fromstring(zf.read("xl/workbook.xml"))
        rels = _ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rid = None
        for el in wb.iter():
            if el.tag.endswith("}sheet"):
                rid = el.attrib.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id") or el.attrib.get("r:id")
                break
        if rid:
            for el in rels.iter():
                if el.tag.endswith("}Relationship") and el.attrib.get("Id") == rid:
                    tgt = (el.attrib.get("Target") or "").lstrip("/")
                    if tgt and not tgt.startswith("xl/"):
                        tgt = "xl/" + tgt
                    if tgt in names:
                        sheet_path = tgt
                    break
    except Exception:
        pass
    if sheet_path not in names:
        cand = sorted(n for n in names if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
        if not cand:
            return [], []
        sheet_path = cand[0]
    root = _ET.fromstring(zf.read(sheet_path))

    def _col_idx(ref):
        m = re.match(r"[A-Z]+", ref or "")
        if not m:
            return 0
        n = 0
        for ch in m.group(0):
            n = n * 26 + (ord(ch) - 64)
        return n - 1

    table = []
    max_col = 0
    for row in root.iter():
        if not row.tag.endswith("}row"):
            continue
        vals = {}
        for c in row:
            if not c.tag.endswith("}c"):
                continue
            ci = _col_idx(c.attrib.get("r") or "")
            t = c.attrib.get("t") or ""
            if t == "inlineStr":
                v = "".join((x.text or "") for x in c.iter() if x.tag.endswith("}t"))
            else:
                ve = None
                for x in c:
                    if x.tag.endswith("}v"):
                        ve = x
                        break
                rawv = (ve.text if ve is not None else "") or ""
                if t == "s":
                    try:
                        v = shared[int(rawv)]
                    except Exception:
                        v = rawv
                else:
                    v = rawv
            vals[ci] = str(v or "").strip()
            if ci + 1 > max_col:
                max_col = ci + 1
        table.append(vals)
    if not table:
        return [], []
    rows = [[r.get(i, "") for i in range(max_col)] for r in table]
    while rows and not any(str(c).strip() for c in rows[-1]):
        rows.pop()
    if not rows:
        return [], []
    headers = rows[0]
    body = []
    for r in rows[1:]:
        if not any(str(c).strip() for c in r):
            continue
        body.append([str(c or "").strip() for c in r])
    return headers, body


@app.post("/api/listings/import_parse")
def listings_import_parse():
    """[2026.12.29.6] 엑셀(.xlsx)·CSV 파일 → 헤더·행 미리보기 데이터(저장 없음). 로그인 필수."""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        f = request.files.get("file")
        if not f:
            return jsonify(ok=False, error="불러올 파일이 없습니다."), 400
        raw = f.read()
        if not raw:
            return jsonify(ok=False, error="빈 파일입니다."), 400
        if len(raw) > 8 * 1024 * 1024:
            return jsonify(ok=False, error="파일은 8MB 이하만 올릴 수 있어요."), 400
        fname = str(f.filename or "")[:120]
        low = fname.lower()
        if low.endswith(".xlsx") or raw[:2] == b"PK":
            try:
                headers, rows = _import_parse_xlsx(raw)
            except Exception as e:  # noqa: BLE001
                return jsonify(ok=False, error=f"엑셀 파일을 읽지 못했습니다: {str(e)[:100]}"), 400
            fmt = "xlsx"
        elif low.endswith(".csv") or low.endswith(".tsv") or low.endswith(".txt"):
            headers, rows = _import_parse_csv(raw)
            fmt = "csv"
        else:
            return jsonify(ok=False, error="CSV(.csv) 또는 엑셀(.xlsx) 파일만 올릴 수 있어요."), 400
        headers = [str(h or "").strip() for h in headers]
        total = len(rows)
        rows = rows[:IMPORT_MAX_ROWS + 1]
        return jsonify(ok=True, headers=headers, rows=rows, total=total, format=fmt, filename=fname, max_rows=IMPORT_MAX_ROWS)
    finally:
        _close_db(conn)


def _import_money_man(v):
    """[2026.12.29.6] 가져오기 금액 문자열('1억 5,000'·'1.5억'·'5,000만원'·'185,000,000원') → 만원 정수."""
    if v is None or v == "":
        return 0
    if isinstance(v, (int, float)):
        return int(round(v))
    raw = str(v).strip()
    s = raw.replace(",", "").replace(" ", "")
    if not s:
        return 0
    is_won = s.endswith("원")
    if is_won:
        s = s[:-1]
    if not re.search(r"[억만천]", s):
        try:
            n = float(s)
        except ValueError:
            return _clean_int(raw)
        return int(round(n / 10000 if is_won else n))
    total = 0.0
    pos = 0
    had_unit = False
    for m in re.finditer(r"([0-9]+(?:\.[0-9]+)?)(억|천만|백만|만|천)?", s):
        total += float(m.group(1)) * {"억": 10000, "천만": 1000, "백만": 100, "만": 1, "천": 0.1}[m.group(2) or "만"]
        if m.group(2):
            had_unit = True
        pos = m.end()
    if pos == 0:
        return _clean_int(raw)
    if is_won and not had_unit:
        total = total / 10000
    return int(round(total))


def _bulk_listing_payload(it, uid, now):
    """일괄 가져오기 1건 → listings 저장용 payload. 주소·제목 자동 보정, 허용값만 유지."""
    addr = str(it.get("address") or "").strip()
    if not addr:
        raise ValueError("주소가 비어 있음")
    title = str(it.get("title") or "").strip() or addr
    prop = str(it.get("prop_type") or "상가").strip() or "상가"
    deal = str(it.get("deal_type") or "매매").strip() or "매매"
    if deal not in ("매매", "전세", "월세", "단기임대"):
        deal = "매매"
    status = str(it.get("status") or "접수").strip() or "접수"
    if status not in ("접수", "광고중", "가계약", "계약진행", "거래완료", "보류"):
        status = "접수"
    extra = it.get("extra_json") if isinstance(it.get("extra_json"), dict) else {}
    extra = dict(extra)
    if it.get("move_in"):
        extra["move_in"] = str(it.get("move_in"))[:120]
    if it.get("violation"):
        extra["violation"] = str(it.get("violation"))[:30]
    extra["imported"] = True
    return crypto_store.encrypt_listing_payload({
        "owner_user_id": uid,
        "title": title[:200],
        "deal_type": deal,
        "prop_type": prop[:30],
        "status": status,
        "address": addr[:200],
        "road_address": str(it.get("road_address") or "").strip()[:200],
        "lat": _clean_coord(it.get("lat")),
        "lng": _clean_coord(it.get("lng")),
        "price_man": _import_money_man(it.get("price_man")),
        "rent_man": _import_money_man(it.get("rent_man")),
        "mgmt_fee_man": _clean_float(it.get("mgmt_fee_man")),
        "area_exclusive_sqm": _clean_float(it.get("area_exclusive_sqm")),
        "area_supply_sqm": _clean_float(it.get("area_supply_sqm")),
        "area_land_sqm": _clean_float(it.get("area_land_sqm")),
        "floor": str(it.get("floor") or "").strip()[:60],
        "total_floor": str(it.get("total_floor") or "").strip()[:30],
        "rooms": str(it.get("rooms") or "").strip()[:40],
        "direction": str(it.get("direction") or "").strip()[:60],
        "parking": str(it.get("parking") or "").strip()[:80],
        "approval_date": str(it.get("approval_date") or "").strip()[:30],
        "features": str(it.get("features") or "").strip()[:2000],
        "private_memo": str(it.get("private_memo") or "").strip()[:2000],
        "extra_json": json.dumps(extra, ensure_ascii=False),
    })


# ── [2026.12.29.8] 엑셀·CSV 일괄 가져오기 — 주소 → 좌표(lat/lng) 병렬 자동 변환 ─────────────
#   · 기존 공용 헬퍼 `_maps_geocode_kr`(maps CLI → Kakao Local → VWorld)를 그대로 재사용하고,
#     지번만 있는 '사직동 98-8' 같은 주소는 내장 지번좌표(`_sajik_static_candidate`)로 보완한다.
#   · 같은 주소가 여러 건이면 1회만 조회(요청 내 중복 제거 + 최근 성공 결과 TTL 캐시).
#   · ThreadPoolExecutor(max_workers=6)로 병렬 변환, 건당 3.5초 · 요청 전체 25초 상한.
#     변환에 실패해도 매물 저장은 계속하고 좌표만 비워 둔 채 geocode_failed 로 보고한다.
IMPORT_GEOCODE_WORKERS = 6
IMPORT_GEOCODE_TIMEOUT_SEC = 3.5
IMPORT_GEOCODE_OVERALL_TIMEOUT = 25.0
IMPORT_GEOCODE_CACHE_TTL_SEC = 6 * 3600
IMPORT_GEOCODE_CACHE_MAX = 2000
_IMPORT_GEOCODE_CACHE = {}
_IMPORT_GEOCODE_CACHE_LOCK = threading.Lock()
_IMPORT_GEOCODE_EXECUTOR = None
_IMPORT_GEOCODE_EXECUTOR_LOCK = threading.Lock()


def _import_addr_key(addr):
    return re.sub(r"\s+", " ", str(addr or "").strip())


def _import_geocode_cache_clear():
    with _IMPORT_GEOCODE_CACHE_LOCK:
        _IMPORT_GEOCODE_CACHE.clear()


def _import_geocode_cache_get(key):
    with _IMPORT_GEOCODE_CACHE_LOCK:
        ent = _IMPORT_GEOCODE_CACHE.get(key)
        if not ent:
            return None
        ts, val = ent
        if (time.time() - ts) > IMPORT_GEOCODE_CACHE_TTL_SEC:
            _IMPORT_GEOCODE_CACHE.pop(key, None)
            return None
        return dict(val)


def _import_geocode_cache_put(key, val):
    with _IMPORT_GEOCODE_CACHE_LOCK:
        if len(_IMPORT_GEOCODE_CACHE) >= IMPORT_GEOCODE_CACHE_MAX:
            for old in list(_IMPORT_GEOCODE_CACHE.keys())[: IMPORT_GEOCODE_CACHE_MAX // 2]:
                _IMPORT_GEOCODE_CACHE.pop(old, None)
        _IMPORT_GEOCODE_CACHE[key] = (time.time(), dict(val))


def _import_geocode_one(address):
    """주소 1건 → {'address','lat','lng','source'} 또는 None. 실패는 캐시하지 않는다."""
    q = _import_addr_key(address)
    if not q:
        return None
    hit = _import_geocode_cache_get(q)
    if hit:
        return hit
    g = None
    try:
        g = _maps_geocode_kr(q)
    except Exception:
        g = None
    if not g or g.get("lat") is None or g.get("lng") is None:
        try:
            sc = _sajik_static_candidate(q)
        except Exception:
            sc = None
        if sc and sc.get("lat") is not None and sc.get("lng") is not None:
            g = {"address": sc.get("address") or q, "lat": sc.get("lat"), "lng": sc.get("lng"), "source": sc.get("source") or ""}
    if not g or g.get("lat") is None or g.get("lng") is None:
        return None
    try:
        out = {
            "address": str(g.get("address") or q).strip()[:200],
            "lat": round(float(g["lat"]), 6),
            "lng": round(float(g["lng"]), 6),
            "source": str(g.get("source") or "")[:40],
        }
    except Exception:
        return None
    _import_geocode_cache_put(q, out)
    return out


def _import_geocode_executor():
    global _IMPORT_GEOCODE_EXECUTOR
    with _IMPORT_GEOCODE_EXECUTOR_LOCK:
        if _IMPORT_GEOCODE_EXECUTOR is None:
            try:
                _IMPORT_GEOCODE_EXECUTOR = ThreadPoolExecutor(max_workers=IMPORT_GEOCODE_WORKERS, thread_name_prefix="import-geo")
            except Exception:
                _IMPORT_GEOCODE_EXECUTOR = None
        return _IMPORT_GEOCODE_EXECUTOR


def _import_geocode_many(addresses, max_workers=None, per_timeout=None, overall_timeout=None):
    """고유 주소 목록을 병렬 변환 → {정규화 주소: 결과 dict | None}.
    건당 per_timeout 초, 요청 전체 overall_timeout 초를 넘기면 실패(None)로 본다."""
    max_workers = max_workers or IMPORT_GEOCODE_WORKERS
    per_timeout = per_timeout or IMPORT_GEOCODE_TIMEOUT_SEC
    overall_timeout = overall_timeout or IMPORT_GEOCODE_OVERALL_TIMEOUT
    out = {}
    keys = []
    seen = set()
    for a in addresses or []:
        k = _import_addr_key(a)
        if not k or k in seen:
            continue
        seen.add(k)
        keys.append(k)
    if not keys:
        return out
    todo = []
    for k in keys:
        hit = _import_geocode_cache_get(k)
        if hit:
            out[k] = hit
        else:
            todo.append(k)
    if todo:
        deadline = time.monotonic() + overall_timeout
        ex = _import_geocode_executor()
        if ex is None:
            for k in todo:
                out.setdefault(k, None)
        else:
            for i in range(0, len(todo), max_workers):
                if time.monotonic() >= deadline:
                    for k in todo[i:]:
                        out.setdefault(k, None)
                    break
                wave = todo[i:i + max_workers]
                futs = {ex.submit(_import_geocode_one, k): k for k in wave}
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    for f, k in futs.items():
                        f.cancel()
                        out[k] = None
                    continue
                done, pending = concurrent.futures.wait(futs.keys(), timeout=min(per_timeout, remaining))
                for f in done:
                    try:
                        out[futs[f]] = f.result(timeout=0)
                    except Exception:
                        out[futs[f]] = None
                for f in pending:
                    f.cancel()
                    out[futs[f]] = None
    for k in keys:
        out.setdefault(k, None)
    return out


@app.post("/api/listings/bulk_import")
def listings_bulk_import():
    """[2026.12.29.6 / 2026.12.29.8] 엑셀·CSV 미리보기 결과를 한 번에 저장(최대 500건).
    duplicate_mode: skip(기본) | overwrite | append — 주소+거래유형+층/호실 기준, 본인(소유자) 계정 매물만 대상.
    [2026.12.29.8] lat/lng 가 비어 있는 행은 address 를 병렬 지오코딩해 좌표를 채운다(동일 주소 1회 조회 · 실패해도 저장).
    응답 추가: geocoded(좌표를 새로 채운 저장 건) · geocode_failed(좌표 없이 저장된 건) · geocode_failed_addresses ·
              geocode_skipped(파일에 좌표가 이미 있던 건) · geocode_lookups(조회한 고유 주소 수)."""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        b = request.get_json(silent=True) or {}
        items = b.get("items") if isinstance(b.get("items"), list) else []
        mode = str(b.get("duplicate_mode") or "skip").strip().lower()
        if mode not in ("skip", "overwrite", "append"):
            mode = "skip"
        if not items:
            return jsonify(ok=False, error="가져올 매물이 없습니다."), 400
        if len(items) > IMPORT_MAX_ROWS:
            items = items[:IMPORT_MAX_ROWS]
        now = _now_iso()
        if supabase_store.is_enabled():
            existing = supabase_store.list_listings(u["id"]) or []
        else:
            existing = [dict(r) for r in conn.execute("SELECT * FROM listings WHERE owner_user_id = ?", (u["id"],)).fetchall()]

        def _keyof(x):
            return (
                re.sub(r"\s+", "", str(x.get("address") or "").strip()),
                str(x.get("deal_type") or "").strip(),
                re.sub(r"\s+", "", str(x.get("floor") or "").strip()),
            )

        by_key = {}
        for e in existing:
            by_key.setdefault(_keyof(e), e)
        imported = updated = skipped = failed = 0
        errors = []
        geocoded = geocode_failed = geocode_skipped = 0
        geocode_failed_addrs = []

        # 1단계 — 행 검증·중복 판정과 '좌표가 빈 저장 대상 행'의 주소 수집 (저장 전에 지오코딩을 병렬로 끝낸다)
        plan = []
        need_addrs = []
        for idx, it in enumerate(items):
            try:
                if not isinstance(it, dict):
                    raise ValueError("행 형식 오류")
                payload = _bulk_listing_payload(it, u["id"], now)
                key = _keyof(payload)
                ex = by_key.get(key)
                action = "insert"
                if ex is not None:
                    if mode == "skip":
                        skipped += 1
                        action = "skip"
                    elif mode == "overwrite":
                        action = "update"
                plan.append({"row": idx + 1, "payload": payload, "key": key, "ex": ex, "action": action})
                # 같은 요청 안의 뒤 행도 앞 행이 만든 중복을 보도록 by_key 를 시뮬레이션한다
                if action == "insert":
                    by_key[key] = {"id": None, "address": payload["address"], "deal_type": payload["deal_type"], "floor": payload["floor"]}
                elif action == "update":
                    by_key[key] = dict(payload, id=(ex or {}).get("id"))
                if action != "skip" and (payload.get("lat") is None or payload.get("lng") is None):
                    ak = _import_addr_key(payload.get("address"))
                    if ak:
                        need_addrs.append(ak)
            except Exception as e:  # noqa: BLE001
                failed += 1
                if len(errors) < 20:
                    errors.append({"row": idx + 1, "error": str(e)[:120]})

        # 2단계 — 고유 주소만 병렬 변환 (같은 주소가 여러 건이면 1회 조회)
        unique_addrs = []
        seen_addrs = set()
        for a in need_addrs:
            if a not in seen_addrs:
                seen_addrs.add(a)
                unique_addrs.append(a)
        geo_map = _import_geocode_many(unique_addrs) if unique_addrs else {}

        # 3단계 — 좌표 반영 후 저장 (지오코딩 실패는 좌표만 비우고 저장은 계속)
        for pl in plan:
            if pl["action"] == "skip":
                continue
            payload = pl["payload"]
            try:
                lat_missing = payload.get("lat") is None or payload.get("lng") is None
                filled = False
                if lat_missing:
                    ak = _import_addr_key(payload.get("address"))
                    g = geo_map.get(ak) if ak else None
                    if g:
                        glat, glng = _clean_coord(g.get("lat")), _clean_coord(g.get("lng"))
                        if glat is not None and glng is not None:
                            payload["lat"], payload["lng"] = glat, glng
                            filled = True
                            gaddr = str(g.get("address") or "").strip()
                            if not payload.get("road_address") and gaddr and _import_addr_key(gaddr) != ak:
                                payload["road_address"] = gaddr[:200]
                broke = False
                if payload.get("lat") is None or payload.get("lng") is None:
                    # 덮어쓰기인데 기존 매물에 좌표가 있으면 기존 좌표를 유지한다(빈 값으로 덮지 않음)
                    ex = pl.get("ex") or {}
                    ex_lat, ex_lng = (_clean_coord(ex.get("lat")), _clean_coord(ex.get("lng"))) if isinstance(ex, dict) else (None, None)
                    if pl["action"] == "update" and ex_lat is not None and ex_lng is not None:
                        payload["lat"], payload["lng"] = ex_lat, ex_lng
                    else:
                        broke = True
                if pl["action"] == "update":
                    patch = {k: v for k, v in payload.items() if k not in ("owner_user_id", "created_at")}
                    patch["updated_at"] = now
                    if supabase_store.is_enabled():
                        supabase_store.update_listing(int(pl["ex"]["id"]), patch)
                    else:
                        cols = [k for k in patch.keys() if k != "id"]
                        conn.execute(
                            f"UPDATE listings SET {','.join(c + '=?' for c in cols)} WHERE id = ? AND owner_user_id = ?",
                            tuple(patch[c] for c in cols) + (int(pl["ex"]["id"]), u["id"]),
                        )
                        conn.commit()
                    updated += 1
                else:
                    payload["created_at"] = now
                    payload["updated_at"] = now
                    if supabase_store.is_enabled():
                        supabase_store.create_listing(payload)
                    else:
                        cols = list(payload.keys())
                        conn.execute(
                            f"INSERT INTO listings ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})",
                            tuple(payload[c] for c in cols),
                        )
                        conn.commit()
                    imported += 1
                if broke:
                    geocode_failed += 1
                    a = str(payload.get("address") or "").strip()
                    if a and a not in geocode_failed_addrs and len(geocode_failed_addrs) < 20:
                        geocode_failed_addrs.append(a)
                elif filled:
                    geocoded += 1
                elif not lat_missing:
                    geocode_skipped += 1
            except Exception as e:  # noqa: BLE001
                failed += 1
                if len(errors) < 20:
                    errors.append({"row": pl["row"], "error": str(e)[:120]})
        return jsonify(
            ok=True, imported=imported, updated=updated, skipped=skipped, failed=failed,
            total=len(items), mode=mode, errors=errors,
            geocoded=geocoded, geocode_failed=geocode_failed,
            geocode_failed_addresses=geocode_failed_addrs,
            geocode_skipped=geocode_skipped, geocode_lookups=len(unique_addrs),
        )
    finally:
        _close_db(conn)


@app.post("/api/listings/geocode_batch")
def listings_geocode_batch():
    """[2026.12.29.8] 주소 목록 → 좌표 일괄 변환(경량 · 저장 없음 · 로그인 필수).
    body: {"addresses": ["부산 동래구 사직동 98-8", ...]} (최대 200개)
    → {"ok": true, "results": {주소: {address, lat, lng, source} | null}, "geocoded": n, "failed": n, "unique": n}"""
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
    finally:
        _close_db(conn)
    b = request.get_json(silent=True) or {}
    addrs = b.get("addresses") if isinstance(b.get("addresses"), list) else []
    addrs = [str(a or "").strip() for a in addrs if str(a or "").strip()][:200]
    if not addrs:
        return jsonify(ok=False, error="변환할 주소가 없습니다."), 400
    uniq = []
    seen = set()
    for a in addrs:
        k = _import_addr_key(a)
        if k and k not in seen:
            seen.add(k)
            uniq.append(k)
    geo = _import_geocode_many(uniq)
    results = {}
    for a in addrs:
        k = _import_addr_key(a)
        if not k or k in results:
            continue
        results[k] = geo.get(k)
    geocoded = sum(1 for k in uniq if geo.get(k))
    return jsonify(ok=True, results=results, geocoded=geocoded, failed=len(uniq) - geocoded, unique=len(uniq))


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
        ex_str = crypto_store.encrypt_extra_json(json.dumps(ex, ensure_ascii=False))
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
        ex_str = crypto_store.encrypt_extra_json(json.dumps(ex, ensure_ascii=False))
        if supabase_store.is_enabled():
            updated = supabase_store.update_listing(lid, {"extra_json": ex_str, "updated_at": _now_iso()})
            return jsonify(ok=True, photos=kept, listing=updated)
        conn.execute("UPDATE listings SET extra_json=?, updated_at=? WHERE id=?", (ex_str, _now_iso(), lid))
        conn.commit()
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (lid,)).fetchone()
        return jsonify(ok=True, photos=kept, listing=_row_to_listing(row))
    finally:
        _close_db(conn)


_PRIVATE_CONTACT_KEYS = ("owner_info", "buyer_tenant_info")


def _clean_contact_info(obj):
    """[2026.12.31.9] .55 3번 — 매수(임차인) 정보 서버측 정리(성명·연락처만 · 길이 제한)."""
    if not isinstance(obj, dict):
        return {}
    out = {}
    nm = str(obj.get("name") or "").strip()[:80]
    ph = str(obj.get("phone") or "").strip()[:40]
    if nm:
        out["name"] = nm
    if ph:
        out["phone"] = ph
    return out


def _strip_private_contact_row(d):
    """[2026.12.31.7] .53 6번 · [2026.12.31.9] .55 3번 — 매물 요약·백업 내보내기에는
    매도(임대인) 정보(owner_info)와 매수(임차인) 정보(buyer_tenant_info)를 절대 넣지 않는다."""
    try:
        if not isinstance(d, dict):
            return d
        ex = d.get("extra_json")
        obj = None
        if isinstance(ex, dict):
            obj = dict(ex)
        elif isinstance(ex, str) and ex.strip():
            parsed = json.loads(ex)
            obj = dict(parsed) if isinstance(parsed, dict) else None
        if obj is not None and any(k in obj for k in _PRIVATE_CONTACT_KEYS):
            for k in _PRIVATE_CONTACT_KEYS:
                obj.pop(k, None)
            d["extra_json"] = json.dumps(obj, ensure_ascii=False)
    except Exception:
        pass
    return d


# .53 이름 호환
_strip_owner_info_row = _strip_private_contact_row


def _backup_listing_row(it, owner_uid, now):
    """[2026.12.31.19] .65 — 백업 JSON 매물 1건 → listings 행(dict). SQLite·Supabase 공용(단일 출처).
    private_memo 는 암호화해 저장한다(이미 암호문이면 encrypt_text 가 그대로 돌려준다)."""
    addr = str(it.get("address") or "").strip()
    title = str(it.get("title") or "").strip() or addr or "복원 매물"
    return {
        "owner_user_id": owner_uid,
        "title": title,
        "deal_type": str(it.get("deal_type") or "매매").strip(),
        "prop_type": str(it.get("prop_type") or "상가").strip(),
        "status": str(it.get("status") or "접수").strip(),
        "address": addr,
        "road_address": str(it.get("road_address") or "").strip(),
        "lat": _clean_coord(it.get("lat")),
        "lng": _clean_coord(it.get("lng")),
        "price_man": _clean_int(it.get("price_man")),
        "rent_man": _clean_int(it.get("rent_man")),
        "mgmt_fee_man": _clean_float(it.get("mgmt_fee_man")),
        "area_exclusive_sqm": _clean_float(it.get("area_exclusive_sqm")),
        "area_supply_sqm": _clean_float(it.get("area_supply_sqm")),
        "area_land_sqm": _clean_float(it.get("area_land_sqm")),
        "floor": str(it.get("floor") or "").strip(),
        "total_floor": str(it.get("total_floor") or "").strip(),
        "rooms": str(it.get("rooms") or "").strip(),
        "direction": str(it.get("direction") or "").strip(),
        "parking": str(it.get("parking") or "").strip(),
        "approval_date": str(it.get("approval_date") or "").strip(),
        "features": str(it.get("features") or "").strip(),
        "private_memo": crypto_store.encrypt_text(str(it.get("private_memo") or "").strip()),
        "created_at": str(it.get("created_at") or now),
        "updated_at": str(it.get("updated_at") or now),
    }


def _backup_settings_values(u, s):
    """[2026.12.31.19] .65 — 백업 JSON 의 사무소 설정 → users 행 값(dict). SQLite·Supabase 공용."""
    allowed = ("office_name", "broker_name", "reg_no", "office_addr", "office_phone")
    return {k: str(s.get(k) if k in s else (u[k] or "")).strip() for k in allowed}


@app.get("/api/manager/export")
def manager_export():
    conn = _get_listings_db()
    try:
        u, err = _require_active_user(conn)
        if err:
            return err
        if supabase_store.is_enabled():
            # [2026.12.31.19] .65 — Supabase 모드: conn 이 None 이라 SQLite 조회가 터지던 것(500)을 Supabase 목록으로 대신한다.
            rows = supabase_store.list_listings(u["id"])
            rows = sorted(rows, key=lambda r: int(r.get("id") or 0))
        else:
            rows = conn.execute(
                "SELECT * FROM listings WHERE owner_user_id = ? ORDER BY id ASC",
                (u["id"],),
            ).fetchall()
        payload = {
            "app": "bibi-map-manager",
            "version": 2,
            "exported_at": _now_iso(),
            "settings": _read_office_settings(conn, u),
            "listings": [_strip_private_contact_row(_row_to_listing(r)) for r in rows],
        }
        return jsonify(payload)
    finally:
        _close_db(conn)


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
        now = _now_iso()
        if supabase_store.is_enabled():
            # [2026.12.31.19] .65 — Supabase 모드 경로(연결 객체 None): replace 는 기존 매물 삭제 후 생성,
            #   설정은 update_user_fields(내부에서 암호화), 매물은 create_listing(내부에서 개인정보 암호화).
            if replace:
                for old in supabase_store.list_listings(u["id"]):
                    try:
                        supabase_store.delete_listing(old["id"])
                    except Exception:
                        pass
            if isinstance(b.get("settings"), dict):
                supabase_store.update_user_fields(u["id"], _backup_settings_values(u, b["settings"]))
            added = 0
            for it in items:
                if not isinstance(it, dict):
                    continue
                supabase_store.create_listing(_backup_listing_row(it, u["id"], now))
                added += 1
            return jsonify(ok=True, imported=added)
        if replace:
            conn.execute("DELETE FROM listings WHERE owner_user_id = ?", (u["id"],))
        if isinstance(b.get("settings"), dict):
            vals_enc = crypto_store.encrypt_user_payload(_backup_settings_values(u, b["settings"]))
            conn.execute(
                "UPDATE users SET office_name=?, broker_name=?, reg_no=?, office_addr=?, office_phone=? WHERE id=?",
                (vals_enc["office_name"], vals_enc["broker_name"], vals_enc["reg_no"], vals_enc["office_addr"], vals_enc["office_phone"], u["id"]),
            )
        added = 0
        for it in items:
            if not isinstance(it, dict):
                continue
            row = _backup_listing_row(it, u["id"], now)
            cols = list(row.keys())
            conn.execute(
                f"INSERT INTO listings ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)})",
                tuple(row[c] for c in cols),
            )
            added += 1
        conn.commit()
        return jsonify(ok=True, imported=added)
    finally:
        _close_db(conn)


# [2026.12.27.15] 중개사무소 색인(FTS5 bigram)을 컨테이너 시작 직후 백그라운드로 미리 적재 —
#   색인이 없을 때 첫 /api/broker_suggest 요청이 동기 빌드로 수십 초 블로킹(또는 gunicorn 60초 타임아웃)되는 것을 막는다.
#   빌드 중 들어온 요청은 동기 대기 없이 즉시 빈 결과를 돌려주고, 적재가 끝나면 곧바로 검색된다.
def _broker_index_warmup():
    try:
        import broker_index
        if not broker_index._is_vworld_ready():
            broker_index.ensure_sync(force=False)
    except Exception:
        pass


if os.environ.get("BROKER_INDEX_AUTOWARM", "1").strip().lower() not in ("0", "false", "no", "off"):
    try:
        threading.Thread(target=_broker_index_warmup, name="broker-index-warmup", daemon=True).start()
    except Exception:
        pass


# [2026.12.31.4] .50 — 주력 권역 주변 실거래 사전 적재 자동 실행
#   · 시작 75초 뒤 첫 점검(캐시가 비어 있거나 core 버킷이 20시간 넘게 오래됐으면 새벽 시간대와 무관하게 1회 적재).
#   · 이후 10분마다 점검하되 새벽 03~07시(또는 28시간 이상 오래됨)에만 갱신한다 — 외부 사이트 부하를 피한다.
if os.environ.get("NEARBY_AUTOWARM", "1").strip().lower() not in ("0", "false", "no", "off"):
    try:
        threading.Thread(target=_nearby_autowarm_loop, name="nearby-autowarm", daemon=True).start()
    except Exception:
        pass


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=False)
