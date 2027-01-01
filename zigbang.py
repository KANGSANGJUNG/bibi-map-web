"""직방(Zigbang) 공개 API 연동 헬퍼.

[2026.12.27.4] 1단계 소스 정리 — app.py에서 분리(동작·캐시 키·전역 상태 동일).
  · 단지 시세(on-danjis)·단지 상세·단지 실거래(rt-prices, dealType=rent 로 전세·월세)
  · 단지 매물 카탈로그(item-catalogs) + item-catalog?areaHoId=... 매물 링크 생성
  · 상가·빌라·원룸·오피스텔 실시간 매물, 인근 단지 전세가율 후보(_zb_complex_ratio_candidates)
라우트·SQLite 캐시(_cache_read/_cache_write)·상수(LIVE_TTL_*, PY_SQM)·_pct·_norm_name 은
app.py에 그대로 두고, 호출 시점에 _app()으로 참조해 순환 import를 피한다.
"""
import math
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


# app.py(런타임)과 동일한 거리 계산 헬퍼 — 예외 시 999999.0
def _coord_or_none(v):
    """좌표·거리 숫자 변환 — 빈 값·NaN·Infinity 는 None."""
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except Exception:
        return None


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


def _force_refresh_on():
    """[2026.12.27.8] /api/lookup?refresh=1 요청 동안 app.py의 contextvar 플래그 확인."""
    try:
        m = sys.modules.get("app")
        fn = getattr(m, "_is_force_refresh", None) if m is not None else None
        return bool(fn()) if callable(fn) else False
    except Exception:
        return False


def _zb_cached(key, ttl, fn):
    now = time.time()
    hit = _ZB_CACHE.get(key)
    # [2026.12.27.8] ↻ 새로고침(refresh=1) 요청은 캐시를 건너뛰고 새로 조회한 값으로 갱신한다.
    if hit and not _force_refresh_on() and (now - hit[0]) < ttl:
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
            # [2027.01.01.21] .87 1번 — 단지 대표 좌표(단지 목록 on-danjis의 lat·lng)를 함께 담아
            # 유사거래 카드가 `위치 비공개` 대신 지도 번호 핀으로 연결되게 한다
            "lat": it.get("lat"), "lng": it.get("lng"),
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
    hit = _app()._cache_read(key, _app().LIVE_TTL_LONG)
    if hit is not None:
        return hit.get("id") or None
    data = _zb_get_json(
        "https://apis.zigbang.com/v2/areaDanjiId/mainByPnu", {"pnu": pnu}, timeout=3.5
    )
    did = data.get("id") if isinstance(data, dict) else None
    _app()._cache_write(key, {"id": did})
    return did or None


def zigbang_danji_detail_cached(did):
    if not did:
        return None
    key = f"zb_danji:{did}"
    hit = _app()._cache_read(key, _app().LIVE_TTL_LONG)
    if hit is not None:
        return hit
    d = _zb_get_json(f"https://apis.zigbang.com/apt/danjis/{did}", timeout=4.0)
    if isinstance(d, dict):
        keep = (
            "id", "name", "local1", "local2", "local3", "bunji", "bcode", "lat", "lng",
            "roadAddress", "jibunAddress", "category2", "총세대수", "사용승인일", "real_type",
        )
        slim = {k: d.get(k) for k in keep}
        _app()._cache_write(key, slim)
        return slim
    return None


def zigbang_rt_prices(did, deal_type: str = "sales", limit: int = 30):
    """직방 단지 실거래 목록 (전국 · 최근순). cache.db 에 6시간 캐시."""
    if not did:
        return []
    key = f"zb_rt:{did}:{deal_type}:{limit}"
    hit = _app()._cache_read(key, _app().LIVE_TTL_SEC)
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
    _app()._cache_write(key, items)
    return items


def zigbang_rt_prices_full(did, deal_type: str = "sales", limit: int = 100):
    """직방 단지 실거래 + 단지 전체 평형 목록(areaInfos)을 함께 돌려준다(6시간 캐시).

    [2026.12.26.5] 평형별 추정가 확대용 — rt-prices 응답의 areaInfos(단지 분양 평형 전체 목록)와
    최근 1~2년 전체 평형 거래를 한 번에 받는다(offset 페이지는 API가 안 먹어 100건 상한).
    """
    if not did:
        return {"data": [], "areaInfos": {}}
    key = f"zb_rt_full:{did}:{deal_type}:{limit}"
    hit = _app()._cache_read(key, _app().LIVE_TTL_SEC)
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
        _app()._cache_write(key, out)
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
            # [2027.01.02.1] .88 1번 — 유사거래 카드 배지(`참고 · 인근 단지`) 삭제.
            # 출처 안내(similar_meta)에만 쓰도록 ref_source 로 옮긴다.
            "ref_source": "참고 · 인근 단지",
        }
        if dt == "전세" and area > 0 and dep_man > 0:
            item["unit_man_py"] = int(round(dep_man / (area / _app().PY_SQM)))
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
        lat = float(lat); lng = float(lng); area_py = float(target_area or 0) / _app().PY_SQM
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
                sale_units.append(p / (a / _app().PY_SQM))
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
            unit = p / (a / _app().PY_SQM)
            if dtyp == "charter" and p > 0:
                jeonse_units.append(unit)
            elif dtyp == "rent" and rent > 0:
                m_rent_units.append(rent / (a / _app().PY_SQM))
                m_dep_units.append(unit)
        if len(jeonse_units) < min_jeonse:
            continue
        if len(sale_units) >= min_sale:
            sale_unit = _app()._pct(sorted(sale_units), 0.5)
            sale_n = len(sale_units)
        elif per_a > 0:
            sale_unit = per_a
            sale_n = len(sale_units)
        else:
            continue
        if sale_unit <= 0:
            continue
        jeonse_unit = _app()._pct(sorted(jeonse_units), 0.5)
        ratio = jeonse_unit / sale_unit
        if ratio < 0.15 or ratio > 1.0:
            continue
        m_yield = ( _app()._pct(sorted(m_rent_units), 0.5) / sale_unit ) if len(m_rent_units) >= min_monthly else None
        m_dep_ratio = ( _app()._pct(sorted(m_dep_units), 0.5) / sale_unit ) if len(m_dep_units) >= min_monthly else None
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
    bname = _app()._norm_name((building or {}).get("bld_nm") or "")
    cands = [it for it in items if it.get("_dist", 99) <= 0.6]

    def rank(it):
        nm = _app()._norm_name(it.get("name") or "")
        name_match = bool(bname and (bname in nm or nm in bname))
        return (0 if name_match else 1, it.get("_dist", 99))

    cands.sort(key=rank)
    checked = 0
    for it in cands[:6]:
        nm = _app()._norm_name(it.get("name") or "")
        name_match = bool(bname and (bname in nm or nm in bname))
        if not name_match and checked >= 2:
            continue
        detail = _zigbang_danji_detail(it.get("id"))
        checked += 1
        if detail:
            bunji = str(detail.get("bunji") or "").strip()
            dlat = _coord_or_none(detail.get("lat"))
            dlng = _coord_or_none(detail.get("lng"))
            if dlat is None:
                dlat = _coord_or_none(it.get("lat"))
            if dlng is None:
                dlng = _coord_or_none(it.get("lng"))
            # [2026.12.27.8] 단지 매물 지도 핀용 단지 좌표 — 상세에 없으면 목록 좌표 사용
            danji_row = {
                "id": it.get("id"),
                "name": detail.get("name") or it.get("name"),
                "bunji": bunji,
                "lat": dlat,
                "lng": dlng,
            }
            if jkey and bunji == jkey:
                return danji_row
            if not jkey and name_match:
                return danji_row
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
                    cands.append((d, k, iid, ilat, ilng))
        if not cands:
            continue
        cands.sort(key=lambda x: x[0])
        exact_items, near_items = [], []
        for d, k, iid, ilat, ilng in cands[:18]:
            det = _zigbang_house_detail(iid)
            if not det:
                continue
            if (det.get("status") or "open") != "open":
                continue
            addr = det.get("address") or {}
            pnu = str(addr.get("pnu") or "")
            row = _map_house_listing(det, labels[k], kind_key=k, badge=badges.get(k))
            # [2026.12.27.8] 지도 번호 핀용 좌표·대상 거리(목록 geohash 응답의 lat/lng)
            row["lat"] = _coord_or_none(ilat)
            row["lng"] = _coord_or_none(ilng)
            row["dist_m"] = round(float(d), 1)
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


def _map_danji_listing(it, dname, did=None, lat=None, lng=None):
    rt = it.get("roomTypeTitle") or {}
    tran = it.get("tranType") or "trade"
    return {
        # [2026.12.27.8] 단지 매물 지도 핀용 좌표 — 같은 단지 매물은 같은 좌표로 묶인다.
        "lat": _coord_or_none(lat),
        "lng": _coord_or_none(lng),
        "dist_m": 0 if (_coord_or_none(lat) is not None and _coord_or_none(lng) is not None) else None,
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
    # [2026.12.27.8] 지도 번호 핀용 좌표 — _zigbang_store_listings 가 붙인 _lat/_lng/_dist_m,
    # _zigbang_house_listings 가 붙인 lat/lng/dist_m 도 함께 읽는다.
    la = _coord_or_none(it.get("_lat"))
    lo = _coord_or_none(it.get("_lng"))
    if la is None:
        la = _coord_or_none(it.get("lat"))
    if lo is None:
        lo = _coord_or_none(it.get("lng"))
    dm = _coord_or_none(it.get("_dist_m"))
    if dm is None:
        dm = _coord_or_none(it.get("dist_m"))
    return {
        "lat": la,
        "lng": lo,
        "dist_m": (round(dm, 1) if dm is not None else None),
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
