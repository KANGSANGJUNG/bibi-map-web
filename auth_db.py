"""Multi-broker authentication, user profiles, images, and listings DB helpers.

Zero extra pip dependencies: uses stdlib sqlite3/secrets/hashlib + Werkzeug (bundled with Flask)
+ Pillow (already in requirements.txt) + requests (already in requirements.txt).
"""

import base64
import io
import os
import secrets
import sqlite3
import tempfile
import time
import urllib.parse
import requests
from PIL import Image, ImageOps
from werkzeug.security import check_password_hash, generate_password_hash

import crypto_store

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("DATA_DIR") or (
    "/tmp" if os.path.isdir("/tmp") else tempfile.gettempdir()
)
LISTINGS_DB_PATH = os.environ.get("LISTINGS_DB_PATH") or os.path.join(
    DATA_DIR, "bibi_listings.db"
)
SESSION_COOKIE_NAME = "bibi_session"
SESSION_TTL_SEC = 60 * 60 * 24 * 14  # 14 days
OAUTH_STATE_TTL_SEC = 60 * 10  # 10 min

ADMIN_EMAILS = {
    e.strip().lower()
    for e in (os.environ.get("ADMIN_EMAILS") or "").split(",")
    if e.strip()
}
AUTO_APPROVE = (os.environ.get("AUTO_APPROVE") or "0").strip().lower() in (
    "1",
    "true",
    "yes",
)


def now_iso() -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S")


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(LISTINGS_DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            provider TEXT NOT NULL DEFAULT 'email',
            provider_id TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL DEFAULT '',
            role TEXT NOT NULL DEFAULT 'broker',
            status TEXT NOT NULL DEFAULT 'pending',
            office_name TEXT NOT NULL DEFAULT '',
            broker_name TEXT NOT NULL DEFAULT '',
            reg_no TEXT NOT NULL DEFAULT '',
            office_addr TEXT NOT NULL DEFAULT '',
            office_phone TEXT NOT NULL DEFAULT '',
            bio TEXT NOT NULL DEFAULT '',
            profile_img TEXT NOT NULL DEFAULT '',
            card_img TEXT NOT NULL DEFAULT '',
            office_img TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT '',
            last_login_at TEXT NOT NULL DEFAULT ''
        )
        """
    )
    conn.execute(
        """
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider
        ON users(provider, provider_id)
        """
    )
    # [2026.12.31.1] .47 — 소셜 로그인(upsert_oauth_user)이 쓰는 phone 컬럼이 오래된 SQLite DB에 없으면 추가한다.
    #   (운영 Supabase users 에는 phone 컬럼이 없고, SQLite 로컬 모드에서만 쓰인다)
    _ucols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
    if "phone" not in _ucols:
        conn.execute("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at REAL NOT NULL,
            expires_at REAL NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS oauth_states (
            state TEXT PRIMARY KEY,
            provider TEXT NOT NULL,
            created_at REAL NOT NULL
        )
        """
    )
    # [2026.12.31.1] .47 — 연결된 로그인 수단(소셜 계정 다중 연결).
    #   이메일 가입 회원에 네이버·카카오·구글 로그인을 연결해도 users.provider(기본 로그인 수단)는
    #   그대로 두고, 로그인한 소셜 계정 (provider, provider_id)를 여기에 모두 기록한다.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS user_identities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            provider TEXT NOT NULL DEFAULT '',
            provider_id TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT '',
            UNIQUE(provider, provider_id)
        )
        """
    )
    conn.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_user_identities_user
        ON user_identities(user_id)
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS listings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_user_id INTEGER NOT NULL DEFAULT 0,
            title TEXT NOT NULL DEFAULT '',
            deal_type TEXT NOT NULL DEFAULT '매매',
            prop_type TEXT NOT NULL DEFAULT '상가',
            status TEXT NOT NULL DEFAULT '접수',
            address TEXT NOT NULL DEFAULT '',
            road_address TEXT NOT NULL DEFAULT '',
            lat REAL,
            lng REAL,
            price_man INTEGER DEFAULT 0,
            rent_man INTEGER DEFAULT 0,
            mgmt_fee_man REAL DEFAULT 0,
            area_exclusive_sqm REAL DEFAULT 0,
            area_supply_sqm REAL DEFAULT 0,
            area_land_sqm REAL DEFAULT 0,
            floor TEXT DEFAULT '',
            total_floor TEXT DEFAULT '',
            rooms TEXT DEFAULT '',
            direction TEXT DEFAULT '',
            parking TEXT DEFAULT '',
            approval_date TEXT DEFAULT '',
            features TEXT DEFAULT '',
            private_memo TEXT DEFAULT '',
            created_at TEXT DEFAULT '',
            updated_at TEXT DEFAULT ''
        )
        """
    )
    # Stage 1 -> Stage 2 migration: ensure owner_user_id exists on older DBs
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(listings)").fetchall()}
    if "owner_user_id" not in cols:
        conn.execute(
            "ALTER TABLE listings ADD COLUMN owner_user_id INTEGER NOT NULL DEFAULT 0"
        )
    if "extra_json" not in cols:
        conn.execute(
            "ALTER TABLE listings ADD COLUMN extra_json TEXT NOT NULL DEFAULT '{}'"
        )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS office_settings (
            k TEXT PRIMARY KEY,
            v TEXT DEFAULT ''
        )
        """
    )
    # [2026.12.28.7] 전역 앱 설정(Supabase app_settings 테이블이 없을 때의 SQLite 폴백) — 예: tour_enabled
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS app_settings (
            k TEXT PRIMARY KEY,
            v TEXT DEFAULT ''
        )
        """
    )
    # [2026.12.28.1] 분석 리포트 30일 임시 보관함 — Supabase 테이블이 없을 때의 안전 폴백 저장소
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS analysis_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL DEFAULT 0,
            pnu TEXT NOT NULL DEFAULT '',
            address TEXT NOT NULL DEFAULT '',
            target_type TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL DEFAULT '',
            payload_json TEXT NOT NULL DEFAULT '{}',
            listing_id INTEGER,
            created_at TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT '',
            expires_at INTEGER
        )
        """
    )
    conn.commit()
    return conn


# [2026.12.31.1] .47 — 연결된 로그인 수단 표시 순서(이메일 → 카카오 → 네이버 → 구글, 그 밖은 이름순)
KNOWN_PROVIDERS = ("email", "kakao", "naver", "google")


def normalize_provider(provider) -> str:
    return str(provider or "").strip().lower()


def _row_val(row, key):
    """sqlite3.Row / dict 어느 쪽이든 안전하게 값 하나를 읽는다."""
    if row is None:
        return ""
    try:
        if hasattr(row, "keys"):
            if key in row.keys():
                return row[key]
            return ""
        if isinstance(row, dict):
            return row.get(key, "")
    except Exception:
        pass
    return ""


def compute_linked_providers(user_row, identities=None) -> list:
    """사용자에게 연결된 로그인 수단 목록(중복 제거 · 이메일→카카오→네이버→구글 순).

    · has_password 가 참이면 'email'
    · users.provider 가 유효한 로그인 수단(email·kakao·naver·google)이면 포함
    · user_identities 의 provider 를 모두 포함
    provider_id 같은 내부 식별자는 돌려주지 않는다.
    """
    keys = set()
    if user_row is not None:
        # [2026.12.31.18] .64 — public_user() 가 password_hash 를 빼고 has_password 불리언만 남긴 행도 받는다.
        if _row_val(user_row, "password_hash") or _row_val(user_row, "has_password"):
            keys.add("email")
        up = normalize_provider(_row_val(user_row, "provider"))
        if up in KNOWN_PROVIDERS:
            keys.add(up)
    for it in identities or []:
        try:
            if hasattr(it, "keys") and "provider" in it.keys():
                p = normalize_provider(it["provider"])
            elif isinstance(it, dict):
                p = normalize_provider(it.get("provider"))
            else:
                p = normalize_provider(str(it))
        except Exception:
            p = ""
        if p:
            keys.add(p)
    out = [p for p in KNOWN_PROVIDERS if p in keys]
    out += sorted(keys - set(KNOWN_PROVIDERS))
    return out


def public_user(row, linked_providers=None) -> dict:
    if not row:
        return None
    # [2026.12.31.16] .62 2번 — 암호화 저장된 회원 정보는 응답 직전에 복호화한다(평문은 그대로).
    row = crypto_store.decrypt_user_row(row)
    keys = row.keys() if hasattr(row, "keys") else list(row.keys())
    has_pw = bool(row["password_hash"]) if "password_hash" in keys else False
    d = {k: row[k] for k in keys if k != "password_hash"}
    d["has_password"] = has_pw
    # [2026.12.31.1] 설정 화면의 '연결된 로그인 수단' 배지용 — identities 없이 부르면 users 행만으로 계산한다.
    if linked_providers is None:
        linked_providers = compute_linked_providers(row, None)
    d["linked_providers"] = list(linked_providers)
    return d


# ── [2026.12.31.1] .47 — user_identities (SQLite) ────────────────────────────
def list_user_identities(conn, user_id) -> list:
    if conn is None or not user_id:
        return []
    try:
        rows = conn.execute(
            "SELECT provider, provider_id, email, created_at FROM user_identities WHERE user_id = ? ORDER BY id ASC",
            (int(user_id),),
        ).fetchall()
    except Exception:
        return []
    return [
        {"provider": r["provider"], "provider_id": r["provider_id"], "email": r["email"], "created_at": r["created_at"]}
        for r in rows
    ]


def list_all_user_identities(conn) -> dict:
    """[2026.12.31.18] .64 — 관리자 목록용: 모든 회원의 연결 수단을 테이블 1회 조회로 묶어
    {user_id: [{"provider": ...}]} 로 돌려준다(N+1 금지). provider_id·email 같은 내부 식별자는 담지 않는다.
    user_identities 테이블이 없거나 실패하면 {} — 호출부는 users 행만으로 폴백한다."""
    if conn is None:
        return {}
    try:
        rows = conn.execute("SELECT user_id, provider FROM user_identities ORDER BY id ASC").fetchall()
    except Exception:
        return {}
    out = {}
    for r in rows:
        try:
            uid = int(r["user_id"])
        except Exception:
            continue
        p = normalize_provider(r["provider"])
        if uid and p:
            out.setdefault(uid, []).append({"provider": p})
    return out


def add_user_identity(conn, user_id, provider, provider_id, email="") -> bool:
    """(user_id, provider, provider_id) 연결을 저장(있으면 갱신). 실패해도 로그인을 막지 않는다."""
    p = normalize_provider(provider)
    pid = str(provider_id or "").strip()
    if conn is None or not user_id or not p or not pid:
        return False
    email_norm = (email or "").strip().lower()
    try:
        existing = conn.execute(
            "SELECT id FROM user_identities WHERE provider = ? AND provider_id = ?",
            (p, pid),
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE user_identities SET user_id = ?, email = CASE WHEN ? != '' THEN ? ELSE email END WHERE id = ?",
                (int(user_id), email_norm, email_norm, existing["id"]),
            )
        else:
            conn.execute(
                "INSERT INTO user_identities (user_id, provider, provider_id, email, created_at) VALUES (?, ?, ?, ?, ?)",
                (int(user_id), p, pid, email_norm, now_iso()),
            )
        conn.commit()
        return True
    except Exception:
        return False


def find_user_by_identity(conn, provider, provider_id):
    """(provider, provider_id)로 이미 연결된 회원을 찾는다(이메일이 바뀌거나 비어 있어도 같은 소셜 계정이면 매칭)."""
    p = normalize_provider(provider)
    pid = str(provider_id or "").strip()
    if conn is None or not p or not pid:
        return None
    try:
        ident = conn.execute(
            "SELECT user_id FROM user_identities WHERE provider = ? AND provider_id = ? LIMIT 1",
            (p, pid),
        ).fetchone()
    except Exception:
        return None
    if not ident:
        return None
    return crypto_store.decrypt_user_row(conn.execute("SELECT * FROM users WHERE id = ?", (ident["user_id"],)).fetchone())


def delete_user_identities(conn, user_id):
    if conn is None or not user_id:
        return
    try:
        conn.execute("DELETE FROM user_identities WHERE user_id = ?", (int(user_id),))
        conn.commit()
    except Exception:
        pass


def user_office_settings(user_row) -> dict:
    if not user_row:
        return {
            "office_name": "",
            "broker_name": "",
            "reg_no": "",
            "office_addr": "",
            "office_phone": "",
        }
    user_row = crypto_store.decrypt_user_row(user_row)
    return {
        "office_name": user_row["office_name"] or "",
        "broker_name": user_row["broker_name"] or user_row["name"] or "",
        "reg_no": user_row["reg_no"] or "",
        "office_addr": user_row["office_addr"] or "",
        "office_phone": user_row["office_phone"] or "",
    }


def has_any_admin(conn) -> bool:
    row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'"
    ).fetchone()
    return bool(row and row["cnt"] > 0)


def create_session(conn, user_id: int) -> str:
    now = time.time()
    token = secrets.token_urlsafe(32)
    # [2026.12.31.16] .62 2번 — DB에는 원문 토큰이 아니라 SHA-256 해시(h:<hex>)만 저장한다.
    conn.execute(
        "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (crypto_store.hash_token(token), user_id, now, now + SESSION_TTL_SEC),
    )
    conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now_iso(), user_id))
    conn.commit()
    return token


def revoke_session(conn, token: str):
    if token:
        # 해시 저장분 + (구) 평문 저장분 모두 삭제
        for k in crypto_store.token_lookup_keys(token):
            conn.execute("DELETE FROM sessions WHERE token = ?", (k,))
        conn.commit()


def revoke_user_sessions(conn, user_id: int):
    conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
    conn.commit()


def get_session_user(conn, token: str):
    if not token:
        return None
    now = time.time()
    sql = """
        SELECT u.* FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > ?
        """
    # ① 해시로 저장된 세션(신규)
    row = conn.execute(sql, (crypto_store.hash_token(token), now)).fetchone()
    if row:
        return crypto_store.decrypt_user_row(row)
    # ② 배포 전 평문 토큰 세션 — 한 번 찾으면 해시로 점진 이전(다음부터는 ①)
    if not crypto_store.is_hashed_token(token):
        row = conn.execute(sql, (token, now)).fetchone()
        if row:
            try:
                hashed = crypto_store.hash_token(token)
                exists = conn.execute("SELECT 1 FROM sessions WHERE token = ?", (hashed,)).fetchone()
                if not exists:
                    conn.execute("UPDATE sessions SET token = ? WHERE token = ?", (hashed, token))
                else:
                    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                conn.commit()
            except Exception:
                pass
            return crypto_store.decrypt_user_row(row)
    return None


def register_email_user(conn, email: str, password: str, name: str, office_name: str = ""):
    email_norm = (email or "").strip().lower()
    import re
    if not email_norm or not re.match(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$", email_norm) or ".." in email_norm:
        return None, "올바른 이메일 주소를 입력해 주세요. (예: name@example.com)"
    if not password or len(password) < 6:
        return None, "비밀번호는 6자 이상 입력해 주세요."
    existing = conn.execute(
        "SELECT * FROM users WHERE LOWER(email) = ? ORDER BY id ASC LIMIT 1",
        (email_norm,),
    ).fetchone()
    if existing:
        if existing["password_hash"]:
            return None, "이미 가입된 이메일 주소입니다. 로그인해 주세요."
        ts = now_iso()
        conn.execute(
            """
            UPDATE users
            SET password_hash = ?,
                last_login_at = ?,
                name = COALESCE(NULLIF(?, ''), name),
                office_name = COALESCE(NULLIF(?, ''), office_name)
            WHERE id = ?
            """,
            (
                generate_password_hash(password),
                ts,
                crypto_store.encrypt_text((name or "").strip()) if (name or "").strip() else "",
                crypto_store.encrypt_text((office_name or "").strip()) if (office_name or "").strip() else "",
                existing["id"],
            ),
        )
        conn.commit()
        user = conn.execute("SELECT * FROM users WHERE id = ?", (existing["id"],)).fetchone()
        return crypto_store.decrypt_user_row(user), None

    is_admin = (not has_any_admin(conn)) or (email_norm in ADMIN_EMAILS)
    role = "admin" if is_admin else "broker"
    status = "active" if (is_admin or AUTO_APPROVE) else "pending"
    ts = now_iso()
    cur = conn.execute(
        """
        INSERT INTO users (
            provider, provider_id, email, name, password_hash, role, status,
            office_name, broker_name, created_at, last_login_at
        ) VALUES ('email', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            email_norm,
            email_norm,
            crypto_store.encrypt_text((name or "").strip() or email_norm.split("@")[0]),
            generate_password_hash(password),
            role,
            status,
            crypto_store.encrypt_text((office_name or "").strip()),
            crypto_store.encrypt_text((name or "").strip()),
            ts,
            ts,
        ),
    )
    conn.commit()
    user = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
    return crypto_store.decrypt_user_row(user), None


def verify_email_login(conn, email: str, password: str):
    email_norm = (email or "").strip().lower()
    user = conn.execute(
        "SELECT * FROM users WHERE LOWER(email) = ? AND password_hash IS NOT NULL AND password_hash != '' ORDER BY id ASC LIMIT 1",
        (email_norm,),
    ).fetchone()
    if not user or not user["password_hash"]:
        return None, "이메일 또는 비밀번호가 올바르지 않습니다."
    if not check_password_hash(user["password_hash"], password or ""):
        return None, "이메일 또는 비밀번호가 올바르지 않습니다."
    return crypto_store.decrypt_user_row(user), None


def upsert_oauth_user(conn, provider: str, provider_id: str, email: str, name: str, avatar_url: str = "", phone: str = ""):
    """[2026.12.31.1] .47 — 로그인한 소셜 계정을 회원에 연결하고 user_identities 에 저장한다.

    찾는 순서: ① users(provider, provider_id) → ② user_identities(provider, provider_id)
    → ③ LOWER(email) 기존 회원 → ④ 신규 가입. ③의 경우 기존 users.provider(기본 로그인 수단)는 덮어쓰지 않는다.
    """
    pid = str(provider_id or "").strip()
    if not pid:
        raise ValueError("Missing provider_id")
    prov = normalize_provider(provider)
    email_norm = (email or "").strip().lower()
    phone_norm = (phone or "").strip()
    name_norm = (name or "").strip()
    avatar_norm = (avatar_url or "").strip()
    ts = now_iso()

    def _finish(uid):
        add_user_identity(conn, uid, prov, pid, email_norm)
        return crypto_store.decrypt_user_row(conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone())
    # [2026.12.31.16] .62 2번 — 이름·전화 등 민감 회원 필드는 암호화해서 저장한다(빈 값이면 기존 값 유지).
    name_enc = crypto_store.encrypt_text(name_norm)
    phone_enc = crypto_store.encrypt_text(phone_norm)

    row = conn.execute(
        "SELECT * FROM users WHERE provider = ? AND provider_id = ?",
        (prov, pid),
    ).fetchone()
    if row:
        conn.execute(
            """
            UPDATE users
            SET last_login_at = ?,
                email = COALESCE(NULLIF(email, ''), ?),
                name = COALESCE(NULLIF(?, ''), name),
                broker_name = COALESCE(NULLIF(broker_name, ''), ?),
                profile_img = COALESCE(NULLIF(profile_img, ''), ?),
                phone = COALESCE(NULLIF(phone, ''), ?)
            WHERE id = ?
            """,
            (ts, email_norm, name_enc, name_enc, avatar_norm, phone_enc, row["id"]),
        )
        conn.commit()
        return _finish(row["id"])

    # ② 이전에 같은 소셜 계정으로 다른(이메일) 회원에 연결해 둔 기록이 있으면 그 회원으로 돌아간다
    linked = find_user_by_identity(conn, prov, pid)
    if linked:
        conn.execute(
            """
            UPDATE users
            SET last_login_at = ?,
                email = COALESCE(NULLIF(email, ''), ?),
                name = COALESCE(NULLIF(name, ''), ?),
                broker_name = COALESCE(NULLIF(broker_name, ''), ?),
                profile_img = COALESCE(NULLIF(profile_img, ''), ?),
                phone = COALESCE(NULLIF(phone, ''), ?)
            WHERE id = ?
            """,
            (ts, email_norm, name_enc, name_enc, avatar_norm, phone_enc, linked["id"]),
        )
        conn.commit()
        return _finish(linked["id"])

    # ③ 같은 이메일의 기존 회원(예: 이메일 가입 → 네이버·카카오 로그인)에 연결 — users.provider 는 그대로 둔다
    if email_norm:
        by_email = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = ? ORDER BY id ASC LIMIT 1",
            (email_norm,),
        ).fetchone()
        if by_email:
            conn.execute(
                """
                UPDATE users
                SET last_login_at = ?,
                    name = COALESCE(NULLIF(name, ''), ?),
                    broker_name = COALESCE(NULLIF(broker_name, ''), ?),
                    profile_img = COALESCE(NULLIF(profile_img, ''), ?),
                    phone = COALESCE(NULLIF(phone, ''), ?)
                WHERE id = ?
                """,
                (ts, name_enc, name_enc, avatar_norm, phone_enc, by_email["id"]),
            )
            conn.commit()
            return _finish(by_email["id"])

    is_admin = (not has_any_admin(conn)) or (bool(email_norm) and email_norm in ADMIN_EMAILS)
    role = "admin" if is_admin else "broker"
    status = "active" if (is_admin or AUTO_APPROVE) else "pending"
    cur = conn.execute(
        """
        INSERT INTO users (
            provider, provider_id, email, name, role, status,
            broker_name, phone, profile_img, created_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            prov,
            pid,
            email_norm,
            crypto_store.encrypt_text(name_norm or f"{prov} 사용자"),
            role,
            status,
            name_enc,
            phone_enc,
            avatar_norm,
            ts,
            ts,
        ),
    )
    conn.commit()
    return _finish(cur.lastrowid)


def process_image_to_data_url(raw_bytes: bytes, max_side: int = 800) -> str:
    img = Image.open(io.BytesIO(raw_bytes))
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", img.size, (255, 255, 255))
        if img.mode == "P":
            img = img.convert("RGBA")
        bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
        img = bg
    elif img.mode != "RGB":
        img = img.convert("RGB")
    img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=82, optimize=True)
    b64 = base64.b64encode(out.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


# ── OAuth 2.0 Providers (Kakao · Google · Naver) ──────────────────────────────
def oauth_providers_config() -> dict:
    kakao_id = (
        os.environ.get("KAKAO_LOGIN_CLIENT_ID")
        or os.environ.get("KAKAO_REST_API_KEY")
        or ""
    ).strip()
    kakao_enabled = (
        bool(kakao_id)
        and (os.environ.get("KAKAO_LOGIN_ENABLED") or "0").strip().lower()
        in ("1", "true", "yes")
    )
    google_id = (os.environ.get("GOOGLE_CLIENT_ID") or "").strip()
    google_secret = (os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip()
    naver_id = (os.environ.get("NAVER_CLIENT_ID") or "").strip()
    naver_secret = (os.environ.get("NAVER_CLIENT_SECRET") or "").strip()
    return {
        "kakao": {
            "enabled": kakao_enabled,
            "client_id": kakao_id,
            "client_secret": (os.environ.get("KAKAO_LOGIN_CLIENT_SECRET") or "").strip(),
        },
        "google": {
            "enabled": bool(google_id and google_secret),
            "client_id": google_id,
            "client_secret": google_secret,
        },
        "naver": {
            "enabled": bool(naver_id and naver_secret),
            "client_id": naver_id,
            "client_secret": naver_secret,
        },
    }


def make_oauth_state(conn, provider: str) -> str:
    now = time.time()
    conn.execute("DELETE FROM oauth_states WHERE created_at < ?", (now - OAUTH_STATE_TTL_SEC,))
    state = secrets.token_urlsafe(24)
    conn.execute(
        "INSERT INTO oauth_states (state, provider, created_at) VALUES (?, ?, ?)",
        (state, provider, now),
    )
    conn.commit()
    return state


def consume_oauth_state(conn, state: str, provider: str) -> bool:
    if not state:
        return False
    now = time.time()
    row = conn.execute(
        "SELECT state FROM oauth_states WHERE state = ? AND provider = ? AND created_at > ?",
        (state, provider, now - OAUTH_STATE_TTL_SEC),
    ).fetchone()
    if not row:
        return False
    conn.execute("DELETE FROM oauth_states WHERE state = ?", (state,))
    conn.commit()
    return True


def build_oauth_authorize_url(provider: str, cfg: dict, redirect_uri: str, state: str) -> str:
    if provider == "kakao":
        params = {
            "response_type": "code",
            "client_id": cfg["client_id"],
            "redirect_uri": redirect_uri,
            "state": state,
        }
        return "https://kauth.kakao.com/oauth/authorize?" + urllib.parse.urlencode(params)
    if provider == "google":
        params = {
            "response_type": "code",
            "client_id": cfg["client_id"],
            "redirect_uri": redirect_uri,
            "scope": "openid email profile",
            "state": state,
            "prompt": "select_account",
        }
        return "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode(params)
    if provider == "naver":
        params = {
            "response_type": "code",
            "client_id": cfg["client_id"],
            "redirect_uri": redirect_uri,
            "state": state,
        }
        return "https://nid.naver.com/oauth2.0/authorize?" + urllib.parse.urlencode(params)
    raise ValueError(f"Unsupported provider: {provider}")


def fetch_oauth_profile(provider: str, cfg: dict, code: str, redirect_uri: str, state: str = "") -> dict:
    if provider == "kakao":
        data = {
            "grant_type": "authorization_code",
            "client_id": cfg["client_id"],
            "redirect_uri": redirect_uri,
            "code": code,
        }
        if cfg.get("client_secret"):
            data["client_secret"] = cfg["client_secret"]
        tok = requests.post("https://kauth.kakao.com/oauth/token", data=data, timeout=10).json()
        access = tok.get("access_token")
        if not access:
            raise RuntimeError(tok.get("error_description") or "Kakao token exchange failed")
        me = requests.get(
            "https://kapi.kakao.com/v2/user/me",
            headers={"Authorization": f"Bearer {access}"},
            timeout=10,
        ).json()
        acc = me.get("kakao_account") or {}
        prof = acc.get("profile") or {}
        return {
            "provider_id": str(me.get("id") or ""),
            "email": acc.get("email") or "",
            "name": acc.get("name") or prof.get("nickname") or "",
            "avatar_url": prof.get("profile_image_url") or prof.get("thumbnail_image_url") or "",
            "phone": acc.get("phone_number") or "",
        }
    if provider == "google":
        tok = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "grant_type": "authorization_code",
                "client_id": cfg["client_id"],
                "client_secret": cfg["client_secret"],
                "redirect_uri": redirect_uri,
                "code": code,
            },
            timeout=10,
        ).json()
        access = tok.get("access_token")
        if not access:
            raise RuntimeError(tok.get("error_description") or "Google token exchange failed")
        me = requests.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access}"},
            timeout=10,
        ).json()
        return {
            "provider_id": str(me.get("sub") or ""),
            "email": me.get("email") or "",
            "name": me.get("name") or "",
            "avatar_url": me.get("picture") or "",
            "phone": "",
        }
    if provider == "naver":
        tok = requests.get(
            "https://nid.naver.com/oauth2.0/token",
            params={
                "grant_type": "authorization_code",
                "client_id": cfg["client_id"],
                "client_secret": cfg["client_secret"],
                "code": code,
                "state": state,
            },
            timeout=10,
        ).json()
        access = tok.get("access_token")
        if not access:
            raise RuntimeError(tok.get("error_description") or "Naver token exchange failed")
        me = requests.get(
            "https://openapi.naver.com/v1/nid/me",
            headers={"Authorization": f"Bearer {access}"},
            timeout=10,
        ).json()
        resp = me.get("response") or {}
        return {
            "provider_id": str(resp.get("id") or ""),
            "email": resp.get("email") or "",
            "name": resp.get("name") or resp.get("nickname") or "",
            "avatar_url": resp.get("profile_image") or "",
            "phone": resp.get("mobile") or resp.get("mobile_e164") or "",
        }
    raise ValueError(f"Unsupported provider: {provider}")
