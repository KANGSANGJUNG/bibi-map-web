"""
Lightweight SQLite index for national certified real estate broker offices
(전국공인중개사사무소표준데이터, data.go.kr tn_pubr_public_med_office_api).

Supports:
- Fast partial-match autocomplete across office_name, broker_name (개공), reg_no
- Progressive background sync (non-blocking daemon thread)
- Monthly auto-refresh (30 days) based on last_sync_ts / crtrYmd
"""
from __future__ import annotations

import os
import sqlite3
import threading
import time
from typing import Any

import requests

API_URL = "https://api.data.go.kr/openapi/tn_pubr_public_med_office_api"
INDEX_PATH = os.environ.get("BROKER_INDEX_PATH") or "/tmp/bibi_broker_index.sqlite"
SYNC_INTERVAL_SEC = 30 * 86400  # 30일 (월 1회 자동 갱신)
ERROR_RETRY_SEC = 3600          # 오류 시 1시간 후 재시도

_lock = threading.Lock()
_sync_state: dict[str, Any] = {
    "syncing": False,
    "started_at": 0.0,
    "last_error": "",
    "progress": 0,
    "total": 0,
}


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(INDEX_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS brokers (
            reg_no TEXT PRIMARY KEY,
            office_name TEXT NOT NULL DEFAULT '',
            broker_name TEXT NOT NULL DEFAULT '',
            broker_type TEXT NOT NULL DEFAULT '',
            office_addr TEXT NOT NULL DEFAULT '',
            office_phone TEXT NOT NULL DEFAULT '',
            aff_cnt TEXT NOT NULL DEFAULT '',
            ast_cnt TEXT NOT NULL DEFAULT '',
            ddc_join_yn TEXT NOT NULL DEFAULT '',
            estbl_reg_ymd TEXT NOT NULL DEFAULT '',
            homepage TEXT NOT NULL DEFAULT '',
            ref_date TEXT NOT NULL DEFAULT ''
        )
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_brokers_office ON brokers(office_name)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_brokers_broker ON brokers(broker_name)")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY,
            val TEXT NOT NULL DEFAULT ''
        )
        """
    )
    return conn


def _get_meta(conn: sqlite3.Connection, key: str, default: str = "") -> str:
    row = conn.execute("SELECT val FROM meta WHERE key = ?", (key,)).fetchone()
    return str(row["val"]) if row else default


def _set_meta(conn: sqlite3.Connection, key: str, val: str) -> None:
    conn.execute(
        "INSERT INTO meta(key, val) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET val=excluded.val",
        (key, val),
    )


def format_api_item(f: dict[str, Any]) -> dict[str, Any]:
    aff = f.get("ogdpLreaCnt")
    ast = f.get("medSpmbrCnt")
    aff_s = "" if aff is None else str(aff).strip()
    ast_s = "" if ast is None else str(ast).strip()
    cnt_parts = []
    if aff_s != "":
        cnt_parts.append(f"소공 {aff_s}명")
    if ast_s != "":
        cnt_parts.append(f"보조원 {ast_s}명")
    return {
        "office_name": (f.get("medOfficeNm") or "").strip(),
        "broker_name": (f.get("rprsvNm") or "").strip(),
        "reg_no": (f.get("estblRegNo") or "").strip(),
        "office_addr": (f.get("lctnRoadNmAddr") or f.get("lctnLotnoAddr") or "").strip(),
        "office_phone": (f.get("telno") or "").strip(),
        "aff_cnt": aff_s,
        "ast_cnt": ast_s,
        "staff_cnt": " / ".join(cnt_parts),
        "has_individual_staff": False,
        "ddc_join_yn": (f.get("ddcJoinYn") or "").strip(),
        "estbl_reg_ymd": (f.get("estblRegYmd") or "").strip(),
        "broker_type": (f.get("opbizLreaClscSe") or "").strip(),
        "homepage": (f.get("hmpgAddr") or "").strip(),
        "ref_date": (f.get("crtrYmd") or "").strip(),
    }


def _row_to_item(r: sqlite3.Row) -> dict[str, Any]:
    aff_s = r["aff_cnt"] or ""
    ast_s = r["ast_cnt"] or ""
    cnt_parts = []
    if aff_s != "":
        cnt_parts.append(f"소공 {aff_s}명")
    if ast_s != "":
        cnt_parts.append(f"보조원 {ast_s}명")
    return {
        "office_name": r["office_name"] or "",
        "broker_name": r["broker_name"] or "",
        "reg_no": r["reg_no"] or "",
        "office_addr": r["office_addr"] or "",
        "office_phone": r["office_phone"] or "",
        "aff_cnt": aff_s,
        "ast_cnt": ast_s,
        "staff_cnt": " / ".join(cnt_parts),
        "has_individual_staff": False,
        "ddc_join_yn": r["ddc_join_yn"] or "",
        "estbl_reg_ymd": r["estbl_reg_ymd"] or "",
        "broker_type": r["broker_type"] or "",
        "homepage": r["homepage"] or "",
        "ref_date": r["ref_date"] or "",
    }


def status() -> dict[str, Any]:
    try:
        conn = _connect()
        try:
            cnt = int(conn.execute("SELECT COUNT(*) FROM brokers").fetchone()[0])
            ref_date = _get_meta(conn, "ref_date", "")
            last_sync_ts = float(_get_meta(conn, "last_sync_ts", "0") or 0)
        finally:
            conn.close()
    except Exception:
        cnt = 0
        ref_date = ""
        last_sync_ts = 0.0
    with _lock:
        syncing = bool(_sync_state["syncing"])
        last_error = str(_sync_state["last_error"])
        progress = int(_sync_state["progress"])
        total = int(_sync_state["total"])
    return {
        "ready": cnt > 0,
        "count": cnt,
        "ref_date": ref_date,
        "last_sync_ts": last_sync_ts,
        "syncing": syncing,
        "progress": progress,
        "total": total,
        "last_error": last_error,
    }


def search(q: str, limit: int = 20) -> list[dict[str, Any]]:
    q = (q or "").strip()
    if not q:
        return []
    like = f"%{q}%"
    prefix = f"{q}%"
    conn = _connect()
    try:
        rows = conn.execute(
            """
            SELECT * FROM brokers
            WHERE office_name LIKE ? OR broker_name LIKE ? OR reg_no LIKE ?
            ORDER BY
                CASE
                    WHEN office_name = ? OR broker_name = ? OR reg_no = ? THEN 0
                    WHEN office_name LIKE ? OR broker_name LIKE ? OR reg_no LIKE ? THEN 1
                    ELSE 2
                END,
                office_name ASC
            LIMIT ?
            """,
            (like, like, like, q, q, q, prefix, prefix, prefix, max(1, min(limit, 50))),
        ).fetchall()
        return [_row_to_item(r) for r in rows]
    finally:
        conn.close()


def _parse_page_payload(data: dict[str, Any]) -> tuple[list[dict[str, Any]], int]:
    resp = data.get("response") if isinstance(data.get("response"), dict) else data
    hdr = resp.get("header") or {}
    rc = hdr.get("resultCode")
    if rc == "03":
        return [], 0
    if rc not in ("00", "0", None, ""):
        raise RuntimeError(f"{rc}: {hdr.get('resultMsg') or 'API error'}")
    body = resp.get("body") or {}
    total_cnt = int(body.get("totalCount") or 0)
    raw_items = body.get("items") or []
    if isinstance(raw_items, dict):
        raw_items = raw_items.get("item") or []
    if isinstance(raw_items, dict):
        raw_items = [raw_items]
    return [x for x in raw_items if isinstance(x, dict)], total_cnt


def _run_sync(api_key: str) -> None:
    max_pages = int(os.environ.get("BROKER_INDEX_MAX_PAGES") or 200)
    num_rows = 1000
    newest_ref = ""
    loaded = 0
    try:
        conn = _connect()
        try:
            page = 1
            total_cnt = 0
            while page <= max_pages:
                r = requests.get(
                    API_URL,
                    params={
                        "serviceKey": api_key,
                        "type": "json",
                        "numOfRows": num_rows,
                        "pageNo": page,
                    },
                    timeout=15,
                )
                if not r.ok or not r.text.lstrip().startswith("{"):
                    if page == 1:
                        raise RuntimeError(f"HTTP {r.status_code}")
                    break
                items, tc = _parse_page_payload(r.json())
                if tc > 0:
                    total_cnt = tc
                if not items:
                    break
                rows_to_insert = []
                for f in items:
                    it = format_api_item(f)
                    if not it["reg_no"]:
                        continue
                    if it["ref_date"] and it["ref_date"] > newest_ref:
                        newest_ref = it["ref_date"]
                    rows_to_insert.append((
                        it["reg_no"],
                        it["office_name"],
                        it["broker_name"],
                        it["broker_type"],
                        it["office_addr"],
                        it["office_phone"],
                        it["aff_cnt"],
                        it["ast_cnt"],
                        it["ddc_join_yn"],
                        it["estbl_reg_ymd"],
                        it["homepage"],
                        it["ref_date"],
                    ))
                if rows_to_insert:
                    conn.executemany(
                        """
                        INSERT INTO brokers(
                            reg_no, office_name, broker_name, broker_type,
                            office_addr, office_phone, aff_cnt, ast_cnt,
                            ddc_join_yn, estbl_reg_ymd, homepage, ref_date
                        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                        ON CONFLICT(reg_no) DO UPDATE SET
                            office_name=excluded.office_name,
                            broker_name=excluded.broker_name,
                            broker_type=excluded.broker_type,
                            office_addr=excluded.office_addr,
                            office_phone=excluded.office_phone,
                            aff_cnt=excluded.aff_cnt,
                            ast_cnt=excluded.ast_cnt,
                            ddc_join_yn=excluded.ddc_join_yn,
                            estbl_reg_ymd=excluded.estbl_reg_ymd,
                            homepage=excluded.homepage,
                            ref_date=excluded.ref_date
                        """,
                        rows_to_insert,
                    )
                    conn.commit()
                loaded += len(rows_to_insert)
                with _lock:
                    _sync_state["progress"] = loaded
                    _sync_state["total"] = total_cnt
                # Early exit when API returns fewer than requested
                if total_cnt and loaded >= total_cnt:
                    break
                if len(items) < min(num_rows, 100):
                    break
                page += 1
                time.sleep(0.05)

            if newest_ref:
                _set_meta(conn, "ref_date", newest_ref)
            _set_meta(conn, "last_sync_ts", str(time.time()))
            conn.commit()
        finally:
            conn.close()
        with _lock:
            _sync_state["last_error"] = ""
    except Exception as e:
        with _lock:
            _sync_state["last_error"] = str(e)[:200]
    finally:
        with _lock:
            _sync_state["syncing"] = False


def ensure_sync(api_key: str, force: bool = False) -> bool:
    """Start a non-blocking background sync if index is empty or older than 30 days."""
    api_key = (api_key or "").strip()
    if not api_key:
        return False
    now = time.time()
    st = status()
    with _lock:
        if _sync_state["syncing"]:
            return False
        if not force:
            if st["ready"] and (now - st["last_sync_ts"] < SYNC_INTERVAL_SEC):
                return False
            if _sync_state["last_error"] and (now - _sync_state["started_at"] < ERROR_RETRY_SEC):
                return False
        _sync_state["syncing"] = True
        _sync_state["started_at"] = now
        _sync_state["progress"] = 0
    t = threading.Thread(target=_run_sync, args=(api_key,), daemon=True)
    t.start()
    return True
