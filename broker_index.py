"""
National certified real estate broker office & agent index powered by
VWorld (국토교통부_부동산중개업정보):
- data/vworld_offices.zip (AL_D171 — 105,740 offices, nationwide incl. 부산 동래구)
- data/vworld_agents.zip  (AL_D172 — 177,976 individual agents: 개공·소공·보조원)

Loads into /tmp/bibi_broker_index.sqlite in ~3 seconds with zero external API flakiness.
Also supports fallback formatting for data.go.kr live API responses.
"""
from __future__ import annotations

import csv
import io
import os
import sqlite3
import threading
import time
import zipfile
from typing import Any

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
OFFICES_ZIP = os.path.join(DATA_DIR, "vworld_offices.zip")
AGENTS_ZIP = os.path.join(DATA_DIR, "vworld_agents.zip")
INDEX_PATH = os.environ.get("BROKER_INDEX_PATH") or "/tmp/bibi_broker_index.sqlite"
INDEX_SCHEMA_VER = "vworld-2"

_lock = threading.Lock()
_sync_state: dict[str, Any] = {
    "syncing": False,
    "started_at": 0.0,
    "last_error": "",
    "progress": 0,
    "total": 0,
}


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(INDEX_PATH, timeout=15)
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
            status_name TEXT NOT NULL DEFAULT '',
            sigungu TEXT NOT NULL DEFAULT '',
            office_addr TEXT NOT NULL DEFAULT '',
            jibun_addr TEXT NOT NULL DEFAULT '',
            office_phone TEXT NOT NULL DEFAULT '',
            aff_cnt TEXT NOT NULL DEFAULT '0',
            ast_cnt TEXT NOT NULL DEFAULT '0',
            ddc_join_yn TEXT NOT NULL DEFAULT '',
            guar_start TEXT NOT NULL DEFAULT '',
            guar_end TEXT NOT NULL DEFAULT '',
            estbl_reg_ymd TEXT NOT NULL DEFAULT '',
            homepage TEXT NOT NULL DEFAULT '',
            ref_date TEXT NOT NULL DEFAULT ''
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS broker_agents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reg_no TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT '',
            role_label TEXT NOT NULL DEFAULT '',
            kind_name TEXT NOT NULL DEFAULT '',
            position_name TEXT NOT NULL DEFAULT '',
            cert_no TEXT NOT NULL DEFAULT '',
            cert_ymd TEXT NOT NULL DEFAULT '',
            ref_date TEXT NOT NULL DEFAULT ''
        )
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_brokers_office ON brokers(office_name)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_brokers_broker ON brokers(broker_name)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_agents_reg ON broker_agents(reg_no)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_agents_name ON broker_agents(name)")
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


def _classify_agent_role(kind_name: str, pos_name: str) -> str:
    if pos_name == "대표":
        return "대표(개공)"
    if kind_name == "공인중개사":
        return "소속공인중개사"
    if kind_name == "중개보조원":
        return "중개보조원"
    return pos_name or kind_name or "기타"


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
        "jibun_addr": (f.get("lctnLotnoAddr") or "").strip(),
        "office_phone": (f.get("telno") or "").strip(),
        "aff_cnt": aff_s,
        "ast_cnt": ast_s,
        "staff_cnt": " / ".join(cnt_parts),
        "has_individual_staff": False,
        "agents": [],
        "ddc_join_yn": (f.get("ddcJoinYn") or "").strip(),
        "guar_start": "",
        "guar_end": "",
        "status_name": "",
        "sigungu": "",
        "estbl_reg_ymd": (f.get("estblRegYmd") or "").strip(),
        "broker_type": (f.get("opbizLreaClscSe") or "").strip(),
        "homepage": (f.get("hmpgAddr") or "").strip(),
        "ref_date": (f.get("crtrYmd") or "").strip(),
    }


def _fetch_agents(conn: sqlite3.Connection, reg_no: str) -> list[dict[str, str]]:
    rows = conn.execute(
        """
        SELECT name, role_label, kind_name, position_name, cert_no, cert_ymd
        FROM broker_agents
        WHERE reg_no = ?
        ORDER BY
            CASE role_label
                WHEN '대표(개공)' THEN 0
                WHEN '소속공인중개사' THEN 1
                WHEN '중개보조원' THEN 2
                ELSE 3
            END,
            name ASC
        """,
        (reg_no,),
    ).fetchall()
    return [
        {
            "name": r["name"] or "",
            "role": r["role_label"] or "",
            "kind": r["kind_name"] or "",
            "position": r["position_name"] or "",
            "cert_no": r["cert_no"] or "",
            "cert_ymd": r["cert_ymd"] or "",
        }
        for r in rows
    ]


def _row_to_item(conn: sqlite3.Connection, r: sqlite3.Row, include_agents: bool = False) -> dict[str, Any]:
    aff_s = r["aff_cnt"] or "0"
    ast_s = r["ast_cnt"] or "0"
    cnt_parts = []
    if aff_s not in ("", "0"):
        cnt_parts.append(f"소공 {aff_s}명")
    if ast_s not in ("", "0"):
        cnt_parts.append(f"보조원 {ast_s}명")
    agents = _fetch_agents(conn, r["reg_no"]) if include_agents else []
    return {
        "office_name": r["office_name"] or "",
        "broker_name": r["broker_name"] or "",
        "reg_no": r["reg_no"] or "",
        "office_addr": r["office_addr"] or r["jibun_addr"] or "",
        "jibun_addr": r["jibun_addr"] or "",
        "office_phone": r["office_phone"] or "",
        "aff_cnt": aff_s,
        "ast_cnt": ast_s,
        "staff_cnt": " / ".join(cnt_parts),
        "has_individual_staff": True,
        "agents": agents,
        "ddc_join_yn": r["ddc_join_yn"] or "",
        "guar_start": r["guar_start"] or "",
        "guar_end": r["guar_end"] or "",
        "status_name": r["status_name"] or "",
        "sigungu": r["sigungu"] or "",
        "estbl_reg_ymd": r["estbl_reg_ymd"] or "",
        "broker_type": r["broker_type"] or "",
        "homepage": r["homepage"] or "",
        "ref_date": r["ref_date"] or "",
        "source": "vworld",
    }


def _read_csv_from_zip(path: str):
    with zipfile.ZipFile(path) as z:
        name = z.namelist()[0]
        raw = z.read(name)
    for enc in ("cp949", "utf-8-sig", "euc-kr"):
        try:
            text = raw.decode(enc)
            break
        except Exception:
            text = ""
    if not text:
        text = raw.decode("cp949", errors="ignore")
    reader = csv.reader(io.StringIO(text))
    next(reader, None)  # skip header
    for row in reader:
        yield row


def _build_from_vworld_zips() -> None:
    if not (os.path.exists(OFFICES_ZIP) and os.path.exists(AGENTS_ZIP)):
        raise FileNotFoundError("vworld_offices.zip / vworld_agents.zip missing")

    conn = _connect()
    try:
        conn.execute("DELETE FROM brokers")
        conn.execute("DELETE FROM broker_agents")
        conn.commit()

        # 1) Load agents first to aggregate counts & representative broker_type
        agent_rows = []
        aff_map: dict[str, int] = {}
        ast_map: dict[str, int] = {}
        rep_type_map: dict[str, str] = {}
        newest_ref = ""

        for row in _read_csv_from_zip(AGENTS_ZIP):
            if len(row) < 12:
                continue
            reg_no = row[2].strip()
            if not reg_no:
                continue
            name = row[4].strip()
            kind_name = row[6].strip()
            cert_no = row[7].strip()
            cert_ymd = row[8].strip()
            pos_name = row[10].strip()
            ref_date = row[11].strip()
            if ref_date and ref_date > newest_ref:
                newest_ref = ref_date
            role_label = _classify_agent_role(kind_name, pos_name)
            if role_label == "대표(개공)":
                rep_type_map[reg_no] = kind_name
            elif role_label == "소속공인중개사":
                aff_map[reg_no] = aff_map.get(reg_no, 0) + 1
            elif role_label == "중개보조원":
                ast_map[reg_no] = ast_map.get(reg_no, 0) + 1
            agent_rows.append((reg_no, name, role_label, kind_name, pos_name, cert_no, cert_ymd, ref_date))

        conn.executemany(
            """
            INSERT INTO broker_agents(reg_no, name, role_label, kind_name, position_name, cert_no, cert_ymd, ref_date)
            VALUES(?,?,?,?,?,?,?,?)
            """,
            agent_rows,
        )
        conn.commit()
        with _lock:
            _sync_state["progress"] = len(agent_rows)

        # 2) Load offices
        office_rows = []
        for row in _read_csv_from_zip(OFFICES_ZIP):
            if len(row) < 14:
                continue
            reg_no = row[2].strip()
            if not reg_no:
                continue
            sigungu = row[1].strip()
            office_name = row[3].strip()
            broker_name = row[4].strip()
            status_name = row[6].strip()
            estbl_reg_ymd = row[7].strip()
            phone = row[8].strip()
            guar_start = row[9].strip()
            guar_end = row[10].strip()
            ref_date = row[11].strip()
            jibun_addr = row[12].strip()
            road_addr = row[13].strip()
            if ref_date and ref_date > newest_ref:
                newest_ref = ref_date
            ddc_join = "Y" if (guar_start or guar_end) else "N"
            office_rows.append((
                reg_no,
                office_name,
                broker_name,
                rep_type_map.get(reg_no, "공인중개사"),
                status_name,
                sigungu,
                road_addr or jibun_addr,
                jibun_addr,
                phone,
                str(aff_map.get(reg_no, 0)),
                str(ast_map.get(reg_no, 0)),
                ddc_join,
                guar_start,
                guar_end,
                estbl_reg_ymd,
                "",
                ref_date,
            ))

        conn.executemany(
            """
            INSERT OR REPLACE INTO brokers(
                reg_no, office_name, broker_name, broker_type, status_name,
                sigungu, office_addr, jibun_addr, office_phone, aff_cnt, ast_cnt,
                ddc_join_yn, guar_start, guar_end, estbl_reg_ymd, homepage, ref_date
            ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            office_rows,
        )
        _set_meta(conn, "schema_ver", INDEX_SCHEMA_VER)
        _set_meta(conn, "source", "vworld")
        _set_meta(conn, "ref_date", newest_ref)
        _set_meta(conn, "last_sync_ts", str(time.time()))
        _set_meta(conn, "agent_count", str(len(agent_rows)))
        conn.commit()
        with _lock:
            _sync_state["progress"] = len(office_rows)
            _sync_state["total"] = len(office_rows)
            _sync_state["last_error"] = ""
    finally:
        conn.close()


def _is_vworld_ready() -> bool:
    if not os.path.exists(INDEX_PATH):
        return False
    try:
        conn = _connect()
        try:
            ver = _get_meta(conn, "schema_ver", "")
            cnt = int(conn.execute("SELECT COUNT(*) FROM brokers").fetchone()[0])
            return ver == INDEX_SCHEMA_VER and cnt > 0
        finally:
            conn.close()
    except Exception:
        return False


def ensure_loaded_sync() -> bool:
    """Ensure local SQLite index is loaded from VWorld ZIPs (blocking ~3s once)."""
    if _is_vworld_ready():
        return True
    with _lock:
        if _sync_state["syncing"]:
            return False
        _sync_state["syncing"] = True
        _sync_state["started_at"] = time.time()
    try:
        _build_from_vworld_zips()
        return True
    except Exception as e:
        with _lock:
            _sync_state["last_error"] = str(e)[:200]
        return False
    finally:
        with _lock:
            _sync_state["syncing"] = False


def ensure_sync(api_key: str = "", force: bool = False) -> bool:
    """Start a background load if VWorld index isn't ready yet (or force rebuild)."""
    if not force and _is_vworld_ready():
        return False
    with _lock:
        if _sync_state["syncing"]:
            return False
        _sync_state["syncing"] = True
        _sync_state["started_at"] = time.time()

    def _job():
        try:
            _build_from_vworld_zips()
        except Exception as e:
            with _lock:
                _sync_state["last_error"] = str(e)[:200]
        finally:
            with _lock:
                _sync_state["syncing"] = False

    threading.Thread(target=_job, daemon=True).start()
    return True


def status() -> dict[str, Any]:
    try:
        conn = _connect()
        try:
            cnt = int(conn.execute("SELECT COUNT(*) FROM brokers").fetchone()[0])
            acnt = int(_get_meta(conn, "agent_count", "0") or 0)
            ref_date = _get_meta(conn, "ref_date", "")
            source = _get_meta(conn, "source", "")
            last_sync_ts = float(_get_meta(conn, "last_sync_ts", "0") or 0)
        finally:
            conn.close()
    except Exception:
        cnt = 0
        acnt = 0
        ref_date = ""
        source = ""
        last_sync_ts = 0.0
    with _lock:
        syncing = bool(_sync_state["syncing"])
        last_error = str(_sync_state["last_error"])
        progress = int(_sync_state["progress"])
        total = int(_sync_state["total"])
    return {
        "ready": cnt > 0,
        "source": source or ("vworld" if os.path.exists(OFFICES_ZIP) else "empty"),
        "count": cnt,
        "agent_count": acnt,
        "ref_date": ref_date,
        "last_sync_ts": last_sync_ts,
        "syncing": syncing,
        "progress": progress,
        "total": total,
        "last_error": last_error,
    }


def get_office(reg_no: str) -> dict[str, Any] | None:
    reg_no = (reg_no or "").strip()
    if not reg_no:
        return None
    ensure_loaded_sync()
    conn = _connect()
    try:
        row = conn.execute("SELECT * FROM brokers WHERE reg_no = ?", (reg_no,)).fetchone()
        if not row:
            return None
        return _row_to_item(conn, row, include_agents=True)
    finally:
        conn.close()


def search(q: str, limit: int = 20, include_agents: bool = False) -> list[dict[str, Any]]:
    q = (q or "").strip()
    if not q:
        return []
    ensure_loaded_sync()
    like = f"%{q}%"
    prefix = f"{q}%"
    conn = _connect()
    try:
        rows = conn.execute(
            """
            SELECT b.*,
                (
                    SELECT GROUP_CONCAT(DISTINCT a2.name || '(' || a2.role_label || ')')
                    FROM broker_agents a2
                    WHERE a2.reg_no = b.reg_no AND a2.name LIKE ?
                ) AS matched_agents,
                CASE
                    WHEN b.office_name = ? THEN 0
                    WHEN b.broker_name = ? THEN 1
                    WHEN b.reg_no = ? THEN 2
                    WHEN b.office_name LIKE ? THEN 3
                    WHEN b.office_name LIKE ? THEN 4
                    WHEN b.broker_name LIKE ? THEN 5
                    WHEN b.broker_name LIKE ? THEN 6
                    WHEN b.reg_no LIKE ? THEN 7
                    ELSE 8
                END AS rank_score,
                CASE WHEN b.status_name = '영업중' THEN 0 ELSE 1 END AS st_score
            FROM brokers b
            WHERE b.office_name LIKE ?
               OR b.broker_name LIKE ?
               OR b.reg_no LIKE ?
               OR EXISTS (SELECT 1 FROM broker_agents a WHERE a.reg_no = b.reg_no AND a.name LIKE ?)
            ORDER BY st_score ASC, rank_score ASC, b.office_name ASC
            LIMIT ?
            """,
            (like, q, q, q, prefix, like, prefix, like, like, like, like, like, like, max(1, min(limit, 50))),
        ).fetchall()
        out = []
        for r in rows:
            item = _row_to_item(conn, r, include_agents=include_agents)
            ma = r["matched_agents"] or ""
            if ma and q not in (item["office_name"] + item["broker_name"] + item["reg_no"]):
                item["matched_agents"] = ma
            out.append(item)
        return out
    finally:
        conn.close()
