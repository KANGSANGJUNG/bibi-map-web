"""Zero-dependency Supabase PostgREST adapter for bibi-map-web.

Activates automatically when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars are set.
Falls back to local SQLite otherwise.
"""

import json
import os
import secrets
import time
import requests
from werkzeug.security import check_password_hash, generate_password_hash

import crypto_store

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


def _cfg():
    url = (os.environ.get("SUPABASE_URL") or "").strip().rstrip("/")
    key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_SERVICE_KEY")
        or ""
    ).strip()
    return url, key


def is_enabled() -> bool:
    url, key = _cfg()
    return bool(url and key)


def _headers(prefer: str = ""):
    _, key = _cfg()
    h = {
        "apikey": key,
        "Content-Type": "application/json",
    }
    # New sb_secret_ / sb_publishable_ keys are not JWTs; only send Bearer for legacy JWT keys.
    if key and not key.startswith("sb_"):
        h["Authorization"] = f"Bearer {key}"
    if prefer:
        h["Prefer"] = prefer
    return h


class SupabaseError(RuntimeError):
    """(2026.12.31.1) PostgREST 오류를 상태 코드·본문과 함께 나른다(테이블 미존재 감지용)."""

    def __init__(self, message, status=None, body=""):
        super().__init__(message)
        self.status = status
        self.body = body


def _req(method: str, table: str, params=None, json_body=None, prefer: str = ""):
    url, _ = _cfg()
    resp = requests.request(
        method,
        f"{url}/rest/v1/{table}",
        headers=_headers(prefer),
        params=params or {},
        json=json_body,
        timeout=12,
    )
    if not resp.ok:
        raise SupabaseError(
            f"Supabase {method} {table} failed ({resp.status_code}): {resp.text[:240]}",
            resp.status_code,
            resp.text[:400],
        )
    if resp.text.strip():
        return resp.json()
    return []


PHOTO_BUCKET = "listing-photos"
_bucket_ready = False


def _storage_headers(content_type: str = ""):
    _, key = _cfg()
    h = {"apikey": key}
    if key and not key.startswith("sb_"):
        h["Authorization"] = f"Bearer {key}"
    if content_type:
        h["Content-Type"] = content_type
    return h


def ensure_listing_photo_bucket():
    global _bucket_ready
    if _bucket_ready:
        return True
    url, _ = _cfg()
    r = requests.post(
        f"{url}/storage/v1/bucket",
        headers=_storage_headers("application/json"),
        json={"id": PHOTO_BUCKET, "name": PHOTO_BUCKET, "public": True},
        timeout=15,
    )
    if r.status_code in (200, 201, 409) or "already exists" in (r.text or "").lower():
        _bucket_ready = True
        return True
    chk = requests.get(
        f"{url}/storage/v1/bucket/{PHOTO_BUCKET}",
        headers=_storage_headers(),
        timeout=10,
    )
    if chk.status_code == 200:
        _bucket_ready = True
        return True
    raise RuntimeError(f"Supabase Storage 버킷 생성 실패: {r.status_code} {r.text[:200]}")


def upload_listing_photo(listing_id: int, raw_bytes: bytes, content_type: str = "image/jpeg"):
    url, _ = _cfg()
    ensure_listing_photo_bucket()
    obj_path = f"listings/{int(listing_id)}/{int(time.time())}-{secrets.token_hex(6)}.jpg"
    r = requests.post(
        f"{url}/storage/v1/object/{PHOTO_BUCKET}/{obj_path}",
        headers={**_storage_headers(content_type), "x-upsert": "true"},
        data=raw_bytes,
        timeout=30,
    )
    if r.status_code not in (200, 201):
        raise RuntimeError(f"사진 업로드 실패: {r.status_code} {r.text[:200]}")
    public_url = f"{url}/storage/v1/object/public/{PHOTO_BUCKET}/{obj_path}"
    return {"url": public_url, "path": obj_path}


def delete_listing_photo(obj_path: str):
    if not obj_path:
        return
    url, _ = _cfg()
    try:
        requests.delete(
            f"{url}/storage/v1/object/{PHOTO_BUCKET}/{obj_path.lstrip('/')}",
            headers=_storage_headers(),
            timeout=15,
        )
    except Exception:
        pass


def upload_listing_registry(listing_id: int, raw_bytes: bytes):
    """등기부등본 원본 PDF를 listing-photos 버킷의 registry/ 접두사 아래 저장한다."""
    url, _ = _cfg()
    ensure_listing_photo_bucket()
    obj_path = f"registry/{int(listing_id)}/{int(time.time())}-{secrets.token_hex(6)}.pdf"
    r = requests.post(
        f"{url}/storage/v1/object/{PHOTO_BUCKET}/{obj_path}",
        headers={**_storage_headers("application/pdf"), "x-upsert": "true"},
        data=raw_bytes,
        timeout=30,
    )
    if r.status_code not in (200, 201):
        raise RuntimeError(f"등기부 PDF 업로드 실패: {r.status_code} {r.text[:200]}")
    public_url = f"{url}/storage/v1/object/public/{PHOTO_BUCKET}/{obj_path}"
    return {"url": public_url, "path": obj_path}


def delete_listing_registry(obj_path: str):
    if not obj_path:
        return
    url, _ = _cfg()
    try:
        requests.delete(
            f"{url}/storage/v1/object/{PHOTO_BUCKET}/{obj_path.lstrip('/')}",
            headers=_storage_headers(),
            timeout=15,
        )
    except Exception:
        pass


def public_user(row) -> dict:
    if not row:
        return None
    row = crypto_store.decrypt_user_row(row)
    return {k: v for k, v in row.items() if k != "password_hash"}


def diagnose() -> dict:
    """Safe, zero-secret connectivity check for Supabase."""
    info_crypto = crypto_store.diag()
    url, key = _cfg()
    if not url or not key:
        return {"enabled": False, "crypto": info_crypto}
    key_kind = (
        "sb_secret"
        if key.startswith("sb_secret_")
        else "sb_publishable"
        if key.startswith("sb_publishable_")
        else "jwt"
        if key.startswith("eyJ")
        else "other"
    )
    url_ok = url.startswith("https://") and ".supabase.co" in url
    info = {
        "enabled": True,
        "url_ok": url_ok,
        "url_has_path": url.replace("https://", "").replace("http://", "").count("/") > 0,
        "key_kind": key_kind,
        "crypto": info_crypto,
    }
    try:
        resp = requests.request(
            "GET",
            f"{url}/rest/v1/users",
            headers=_headers(),
            params={"select": "id", "limit": "1"},
            timeout=10,
        )
        info["http_status"] = resp.status_code
        info["ok"] = bool(resp.ok)
        if not resp.ok:
            # Redact key if somehow echoed
            msg = (resp.text or "").replace(key, "[REDACTED]")[:220]
            info["error"] = msg
    except Exception as e:
        info["ok"] = False
        info["error"] = f"{type(e).__name__}: {str(e).replace(key, '[REDACTED]')[:180]}"
    # [2026.12.31.1] user_identities 테이블 준비 여부(없으면 app_settings 폴백 저장) — 비밀값 없음
    try:
        r2 = requests.request(
            "GET",
            f"{url}/rest/v1/{IDENTITIES_TABLE}",
            headers=_headers(),
            params={"select": "id", "limit": "1"},
            timeout=10,
        )
        info["user_identities_table"] = bool(r2.ok)
        if r2.ok:
            info["identities_storage"] = "table"
        else:
            body = (r2.text or "").replace(key, "[REDACTED]")[:160]
            info["identities_storage"] = "app_settings_fallback" if _is_missing_table_error(body) else "unknown"
            info["user_identities_error"] = f"{r2.status_code}: {body}"
    except Exception as e:
        info["user_identities_table"] = None
        info["identities_storage"] = "unknown"
        info["user_identities_error"] = type(e).__name__
    return info


def has_any_admin() -> bool:
    rows = _req("GET", "users", params={"role": "eq.admin", "select": "id", "limit": "1"})
    return bool(rows)


def get_user(uid: int):
    rows = _req("GET", "users", params={"id": f"eq.{int(uid)}", "limit": "1"})
    return crypto_store.decrypt_user_row(rows[0]) if rows else None


def find_user_by_provider(provider: str, provider_id: str):
    rows = _req(
        "GET",
        "users",
        params={"provider": f"eq.{provider}", "provider_id": f"eq.{provider_id}", "limit": "1"},
    )
    return crypto_store.decrypt_user_row(rows[0]) if rows else None


# ── [2026.12.31.1] .47 — 연결된 로그인 수단(user_identities) ─────────────────────
#   운영 Supabase에 user_identities 테이블이 아직 없어도(PGRST205/404) 로그인·가입이 절대 깨지지 않도록,
#   테이블이 없으면 이미 있는 app_settings 테이블(k="user_identities_<user_id>", v=JSON 배열)에 임시 저장한다.
#   supabase_schema.sql 의 user_identities DDL 을 실행해 테이블이 생기면 다음 조회·저장 때 자동으로 옮긴다.
IDENTITIES_TABLE = "user_identities"
_IDENTITIES_FALLBACK_PREFIX = "user_identities_"
_IDENTITIES_RETRY_SEC = 600
_identities_missing_until = 0.0


def _provider_norm(provider) -> str:
    return str(provider or "").strip().lower()


def _identities_table_ok() -> bool:
    return time.time() >= _identities_missing_until


def _mark_identities_missing():
    global _identities_missing_until
    _identities_missing_until = time.time() + _IDENTITIES_RETRY_SEC


def _is_missing_table_error(exc) -> bool:
    msg = str(exc or "").lower()
    return (
        "pgrst205" in msg
        or "42p01" in msg
        or "could not find the table" in msg
        or "does not exist" in msg
        or "failed (404)" in msg
    )


def _fallback_key(user_id) -> str:
    # PostgREST 필터에서 예약문자( : . , )가 없는 키를 쓴다
    return f"{_IDENTITIES_FALLBACK_PREFIX}{int(user_id)}"


def _fallback_clean_items(raw_items) -> list:
    out = []
    if isinstance(raw_items, list):
        for it in raw_items:
            if isinstance(it, dict) and it.get("provider") and it.get("provider_id") is not None:
                p = _provider_norm(it.get("provider"))
                pid = str(it.get("provider_id") or "").strip()
                if p and pid:
                    out.append({
                        "provider": p,
                        "provider_id": pid,
                        "email": str(it.get("email") or ""),
                        "created_at": str(it.get("created_at") or ""),
                    })
    return out


def _fallback_read_identities(user_id) -> list:
    try:
        rows = _req(
            "GET", "app_settings",
            params={"k": f"eq.{_fallback_key(user_id)}", "select": "v", "limit": "1"},
        )
    except Exception:
        return []
    if not rows:
        return []
    try:
        return _fallback_clean_items(json.loads((rows[0] or {}).get("v") or "[]"))
    except Exception:
        return []


def _fallback_write_identities(user_id, items) -> bool:
    try:
        _req(
            "POST", "app_settings",
            params={"on_conflict": "k"},
            json_body={"k": _fallback_key(user_id), "v": json.dumps(items, ensure_ascii=False)},
            prefer="resolution=merge-duplicates,return=minimal",
        )
        return True
    except Exception:
        return False


def _fallback_delete_identities(user_id):
    try:
        _req("DELETE", "app_settings", params={"k": f"eq.{_fallback_key(user_id)}"}, prefer="return=minimal")
    except Exception:
        pass


def _fallback_merge_identity(user_id, provider, provider_id, email, created_at) -> bool:
    items = _fallback_read_identities(user_id)
    p = _provider_norm(provider)
    pid = str(provider_id or "").strip()
    for it in items:
        if it["provider"] == p and it["provider_id"] == pid:
            if (email or "").strip():
                it["email"] = (email or "").strip().lower()
            break
    else:
        items.append({
            "provider": p,
            "provider_id": pid,
            "email": (email or "").strip().lower(),
            "created_at": created_at or now_iso(),
        })
    return _fallback_write_identities(user_id, items)


def _identities_insert_table(user_id, provider, provider_id, email, created_at):
    _req(
        "POST", IDENTITIES_TABLE,
        params={"on_conflict": "provider,provider_id"},
        json_body={
            "user_id": int(user_id),
            "provider": _provider_norm(provider),
            "provider_id": str(provider_id),
            "email": (email or "").strip().lower(),
            "created_at": created_at or now_iso(),
        },
        prefer="resolution=merge-duplicates,return=minimal",
    )


def _identities_rows_table(user_id) -> list:
    rows = _req(
        "GET", IDENTITIES_TABLE,
        params={
            "user_id": f"eq.{int(user_id)}",
            "select": "provider,provider_id,email,created_at",
            "order": "id.asc",
        },
    )
    return [dict(r) for r in (rows or [])]


def _migrate_fallback_to_table(user_id) -> list:
    """app_settings 폴백에 쌓인 연결 기록을 user_identities 테이블로 옮긴다(테이블이 있을 때만)."""
    items = _fallback_read_identities(user_id)
    if not items:
        return []
    moved = []
    for it in items:
        try:
            _identities_insert_table(user_id, it["provider"], it["provider_id"], it.get("email", ""), it.get("created_at", ""))
            moved.append(it)
        except Exception as e:
            if _is_missing_table_error(e):
                _mark_identities_missing()
                raise
    if moved and len(moved) == len(items):
        _fallback_delete_identities(user_id)
    return moved


def list_all_user_identities() -> dict:
    """[2026.12.31.18] .64 — 관리자 목록용: 모든 회원의 연결 수단을 user_identities 테이블 전체 1회 조회로 묶어
    {user_id: [{"provider": ...}]} 로 돌려준다(N+1 금지). provider_id·email 같은 내부 식별자는 담지 않는다.
    테이블 없음/조회 실패 시 {} — 호출부는 users 행만으로 폴백한다."""
    out = {}
    if not _identities_table_ok():
        return out
    try:
        rows = _req("GET", IDENTITIES_TABLE, params={"select": "user_id,provider"})
    except SupabaseError as e:
        if _is_missing_table_error(e):
            _mark_identities_missing()
        return out
    except Exception:
        return out
    for r in (rows or []):
        if not isinstance(r, dict):
            continue
        try:
            uid = int(r.get("user_id") or 0)
        except Exception:
            continue
        p = _provider_norm(r.get("provider"))
        if uid and p:
            out.setdefault(uid, []).append({"provider": p})
    return out


def list_user_identities(user_id) -> list:
    """[2026.12.31.1] 사용자에 연결된 (provider, provider_id) 목록. 어떤 실패도 로그인을 막지 않는다."""
    try:
        uid = int(user_id)
    except Exception:
        return []
    if not uid:
        return []
    if _identities_table_ok():
        try:
            rows = _identities_rows_table(uid)
            if rows:
                return rows
            # 테이블은 있으나 비어 있으면 예전 폴백 기록을 옮겨 온다
            moved = _migrate_fallback_to_table(uid)
            return moved if moved else []
        except Exception as e:
            if _is_missing_table_error(e):
                _mark_identities_missing()
            # 그 밖의 오류(네트워크 등)도 아래 폴백 읽기로 이어 간다
    return _fallback_read_identities(uid)


def add_user_identity(user_id, provider, provider_id, email="") -> bool:
    """[2026.12.31.1] OAuth 로그인한 (provider, provider_id)를 회원에 연결 저장. 실패해도 예외를 던지지 않는다."""
    try:
        uid = int(user_id)
    except Exception:
        return False
    p = _provider_norm(provider)
    pid = str(provider_id or "").strip()
    if not uid or not p or not pid:
        return False
    ts = now_iso()
    if _identities_table_ok():
        try:
            _migrate_fallback_to_table(uid)
            _identities_insert_table(uid, p, pid, email, ts)
            return True
        except Exception as e:
            if _is_missing_table_error(e):
                _mark_identities_missing()
    return _fallback_merge_identity(uid, p, pid, email, ts)


def find_user_by_identity(provider: str, provider_id: str):
    """[2026.12.31.1] (provider, provider_id)로 이미 연결된 회원을 찾는다(이메일이 바뀌거나 비어 있어도 매칭)."""
    p = _provider_norm(provider)
    pid = str(provider_id or "").strip()
    if not p or not pid:
        return None
    if _identities_table_ok():
        try:
            rows = _req(
                "GET", IDENTITIES_TABLE,
                params={"provider": f"eq.{p}", "provider_id": f"eq.{pid}", "select": "user_id", "limit": "1"},
            )
            if rows:
                uid = rows[0].get("user_id")
                if uid:
                    return get_user(uid)
        except Exception as e:
            if _is_missing_table_error(e):
                _mark_identities_missing()
    # app_settings 폴백 저장소에서도 찾는다(테이블이 없거나, 테이블 생성 직후 아직 옮기지 않은 기록)
    try:
        rows = _req("GET", "app_settings", params={"select": "k,v"})
    except Exception:
        return None
    for r in rows or []:
        k = str((r or {}).get("k") or "")
        if not k.startswith(_IDENTITIES_FALLBACK_PREFIX):
            continue
        try:
            uid = int(k[len(_IDENTITIES_FALLBACK_PREFIX):])
            items = _fallback_clean_items(json.loads((r or {}).get("v") or "[]"))
        except Exception:
            continue
        for it in items:
            if it["provider"] == p and it["provider_id"] == pid:
                try:
                    return get_user(uid)
                except Exception:
                    return None
    return None


def delete_user_identities(user_id):
    try:
        _req("DELETE", IDENTITIES_TABLE, params={"user_id": f"eq.{int(user_id)}"}, prefer="return=minimal")
    except Exception:
        pass
    _fallback_delete_identities(user_id)


def create_session(user_id: int) -> str:
    now = time.time()
    token = secrets.token_urlsafe(32)
    # [2026.12.31.16] .62 2번 — DB에는 SHA-256 해시(h:<hex>)만 저장, 쿠키에는 원문 토큰을 돌려준다.
    _req(
        "POST",
        "sessions",
        json_body={
            "token": crypto_store.hash_token(token),
            "user_id": int(user_id),
            "created_at": now,
            "expires_at": now + SESSION_TTL_SEC,
        },
        prefer="return=minimal",
    )
    _req(
        "PATCH",
        "users",
        params={"id": f"eq.{int(user_id)}"},
        json_body={"last_login_at": now_iso()},
        prefer="return=minimal",
    )
    return token


def revoke_session(token: str):
    if token:
        # 해시 저장분 + (구) 평문 저장분 모두 삭제
        for k in crypto_store.token_lookup_keys(token):
            _req("DELETE", "sessions", params={"token": f"eq.{k}"}, prefer="return=minimal")


def revoke_user_sessions(user_id: int):
    _req("DELETE", "sessions", params={"user_id": f"eq.{int(user_id)}"}, prefer="return=minimal")


def get_session_user(token: str):
    if not token:
        return None
    now = time.time()
    hashed = crypto_store.hash_token(token)
    rows = _req(
        "GET",
        "sessions",
        params={"token": f"eq.{hashed}", "expires_at": f"gt.{now}", "select": "user_id", "limit": "1"},
    )
    if rows:
        return get_user(rows[0]["user_id"])
    # 구 평문 토큰 세션 하위 호환 — 찾으면 해시로 옮기고 그 사용자를 돌려준다(배포 직후 로그아웃 0).
    if crypto_store.is_hashed_token(token):
        return None
    rows = _req(
        "GET",
        "sessions",
        params={"token": f"eq.{token}", "expires_at": f"gt.{now}", "select": "user_id", "limit": "1"},
    )
    if not rows:
        return None
    try:
        _req(
            "PATCH",
            "sessions",
            params={"token": f"eq.{token}"},
            json_body={"token": hashed},
            prefer="return=minimal",
        )
    except Exception:
        pass
    return get_user(rows[0]["user_id"])


def find_user_by_email(email: str):
    email_norm = (email or "").strip().lower()
    if not email_norm:
        return None
    rows = _req(
        "GET",
        "users",
        params={"email": f"ilike.{email_norm}", "order": "id.asc", "limit": "1"},
    )
    return crypto_store.decrypt_user_row(rows[0]) if rows else None


def register_email_user(email: str, password: str, name: str, office_name: str = ""):
    email_norm = (email or "").strip().lower()
    import re
    if not email_norm or not re.match(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$", email_norm) or ".." in email_norm:
        return None, "올바른 이메일 주소를 입력해 주세요. (예: name@example.com)"
    if not password or len(password) < 6:
        return None, "비밀번호는 6자 이상 입력해 주세요."
    existing = find_user_by_email(email_norm)
    if existing:
        if existing.get("password_hash"):
            return None, "이미 가입된 이메일 주소입니다. 로그인해 주세요."
        patch = {
            "password_hash": generate_password_hash(password),
            "last_login_at": now_iso(),
        }
        if (name or "").strip() and not existing.get("name"):
            patch["name"] = name.strip()
        if (office_name or "").strip() and not existing.get("office_name"):
            patch["office_name"] = office_name.strip()
        updated = update_user_fields(existing["id"], patch)
        return updated, None
    is_admin = (not has_any_admin()) or (email_norm in ADMIN_EMAILS)
    role = "admin" if is_admin else "broker"
    status = "active" if (is_admin or AUTO_APPROVE) else "pending"
    ts = now_iso()
    rows = _req(
        "POST",
        "users",
        json_body=crypto_store.encrypt_user_payload({
            "provider": "email",
            "provider_id": email_norm,
            "email": email_norm,
            "name": (name or "").strip() or email_norm.split("@")[0],
            "password_hash": generate_password_hash(password),
            "role": role,
            "status": status,
            "office_name": (office_name or "").strip(),
            "broker_name": (name or "").strip(),
            "created_at": ts,
            "last_login_at": ts,
        }),
        prefer="return=representation",
    )
    return (crypto_store.decrypt_user_row(rows[0]) if rows else None), None


def verify_email_login(email: str, password: str):
    email_norm = (email or "").strip().lower()
    user = find_user_by_email(email_norm)
    if not user or not user.get("password_hash"):
        return None, "이메일 또는 비밀번호가 올바르지 않습니다."
    if not check_password_hash(user["password_hash"], password or ""):
        return None, "이메일 또는 비밀번호가 올바르지 않습니다."
    return user, None


def upsert_oauth_user(provider: str, provider_id: str, email: str, name: str, avatar_url: str = "", phone: str = ""):
    """[2026.12.31.1] .47 — 로그인한 소셜 계정을 회원에 연결하고 user_identities 에 저장한다.

    찾는 순서: ① users(provider, provider_id) → ② user_identities(provider, provider_id)
    → ③ LOWER(email) 기존 회원 → ④ 신규 가입. ③의 경우 기존 users.provider(기본 로그인 수단)는 덮어쓰지 않는다.
    user_identities 저장이 실패해도(테이블 미존재 포함) 로그인은 그대로 진행한다.
    """
    prov = _provider_norm(provider)
    pid = str(provider_id or "").strip()
    if not pid:
        raise ValueError("Missing provider_id")
    email_norm = (email or "").strip().lower()
    # [2026.12.27.7 핫픽스] users 테이블에는 phone 컬럼이 없다(실제 컬럼은 office_phone) —
    # PostgREST 가 PGRST204 "Could not find the 'phone' column" 로 거부하므로 phone 인자는
    # 호출부 시그니처 호환을 위해 받기만 하고 PATCH/POST 본문에는 절대 넣지 않는다.
    phone_norm = (phone or "").strip()  # noqa: F841 — Supabase로 전송하지 않음
    name_norm = (name or "").strip()
    avatar_norm = (avatar_url or "").strip()
    ts = now_iso()

    def _record_identity(uid):
        if uid is None:
            return
        try:
            add_user_identity(uid, prov, pid, email_norm)
        except Exception:
            pass

    row = find_user_by_provider(prov, pid)
    if row:
        patch = {"last_login_at": ts}
        if email_norm and not row.get("email"):
            patch["email"] = email_norm
        if name_norm:
            patch["name"] = name_norm
        if name_norm and not row.get("broker_name"):
            patch["broker_name"] = name_norm
        if avatar_norm and not row.get("profile_img"):
            patch["profile_img"] = avatar_norm
        rows = _req(
            "PATCH",
            "users",
            params={"id": f"eq.{row['id']}"},
            json_body=crypto_store.encrypt_user_payload(patch),
            prefer="return=representation",
        )
        out = crypto_store.decrypt_user_row(rows[0]) if rows else row
        _record_identity(out.get("id") or row.get("id"))
        return out

    # ② 이전에 같은 소셜 계정으로 다른(이메일) 회원에 연결해 둔 기록이 있으면 그 회원으로 돌아간다
    linked = None
    try:
        linked = find_user_by_identity(prov, pid)
    except Exception:
        linked = None
    if linked:
        patch = {"last_login_at": ts}
        if email_norm and not linked.get("email"):
            patch["email"] = email_norm
        if name_norm and not linked.get("name"):
            patch["name"] = name_norm
        if name_norm and not linked.get("broker_name"):
            patch["broker_name"] = name_norm
        if avatar_norm and not linked.get("profile_img"):
            patch["profile_img"] = avatar_norm
        out = update_user_fields(linked["id"], patch) or linked
        _record_identity(out.get("id") or linked.get("id"))
        return out

    # ③ 같은 이메일의 기존 회원(예: 이메일 가입 → 네이버·카카오 로그인)에 연결 — users.provider 는 그대로 둔다
    if email_norm:
        by_email = find_user_by_email(email_norm)
        if by_email:
            patch = {"last_login_at": ts}
            if not by_email.get("name") and name_norm:
                patch["name"] = name_norm
            if not by_email.get("broker_name") and name_norm:
                patch["broker_name"] = name_norm
            if not by_email.get("profile_img") and avatar_norm:
                patch["profile_img"] = avatar_norm
            out = update_user_fields(by_email["id"], patch) or by_email
            _record_identity(out.get("id") or by_email.get("id"))
            return out

    is_admin = (not has_any_admin()) or (bool(email_norm) and email_norm in ADMIN_EMAILS)
    role = "admin" if is_admin else "broker"
    status = "active" if (is_admin or AUTO_APPROVE) else "pending"
    rows = _req(
        "POST",
        "users",
        json_body=crypto_store.encrypt_user_payload({
            "provider": prov,
            "provider_id": pid,
            "email": email_norm,
            "name": name_norm or f"{prov} 사용자",
            "role": role,
            "status": status,
            "broker_name": name_norm,
            "profile_img": avatar_norm,
            "created_at": ts,
            "last_login_at": ts,
        }),
        prefer="return=representation",
    )
    new_user = crypto_store.decrypt_user_row(rows[0]) if rows else None
    if new_user:
        _record_identity(new_user.get("id"))
    return new_user


def make_oauth_state(provider: str) -> str:
    now = time.time()
    try:
        _req("DELETE", "oauth_states", params={"created_at": f"lt.{now - OAUTH_STATE_TTL_SEC}"}, prefer="return=minimal")
    except Exception:
        pass
    state = secrets.token_urlsafe(24)
    _req("POST", "oauth_states", json_body={"state": state, "provider": provider, "created_at": now}, prefer="return=minimal")
    return state


def consume_oauth_state(state: str, provider: str) -> bool:
    if not state:
        return False
    now = time.time()
    rows = _req(
        "GET",
        "oauth_states",
        params={"state": f"eq.{state}", "provider": f"eq.{provider}", "created_at": f"gt.{now - OAUTH_STATE_TTL_SEC}", "limit": "1"},
    )
    if not rows:
        return False
    _req("DELETE", "oauth_states", params={"state": f"eq.{state}"}, prefer="return=minimal")
    return True


def update_user_fields(uid: int, patch: dict):
    # [2026.12.31.16] .62 2번 — 민감 회원 필드 암호화 저장 · 응답은 복호화
    body = crypto_store.encrypt_user_payload(patch)
    rows = _req("PATCH", "users", params={"id": f"eq.{int(uid)}"}, json_body=body, prefer="return=representation")
    return crypto_store.decrypt_user_row(rows[0]) if rows else None


def list_users_with_counts(identities_by_uid=None):
    """관리자 목록 — 사용자별 매물 수 + [2026.12.31.18] .64 연결된 로그인 수단(linked_providers) 전부.
    identities_by_uid({uid: [{'provider': ...}]}) 를 주면 users 행만으로는 알 수 없는 소셜 연결(네이버·카카오·구글)까지
    auth_db.compute_linked_providers 로 합쳐 linked_providers 를 채운다(주지 않으면 users 행만으로 계산)."""
    users = _req("GET", "users", params={"order": "id.desc"})
    listings = _req("GET", "listings", params={"select": "owner_user_id"})
    counts = {}
    for l in listings:
        oid = l.get("owner_user_id") or 0
        counts[oid] = counts.get(oid, 0) + 1
    idmap = identities_by_uid if isinstance(identities_by_uid, dict) else {}
    try:
        import auth_db as _auth_db
    except Exception:
        _auth_db = None
    out = []
    for u in users:
        d = public_user(u)
        d["listing_count"] = counts.get(u["id"], 0)
        if _auth_db is not None:
            try:
                uid = u.get("id")
                ids = idmap.get(uid) or idmap.get(str(uid)) or []
                d["linked_providers"] = _auth_db.compute_linked_providers(crypto_store.decrypt_user_row(u), ids)
            except Exception:
                pass
        out.append(d)
    order = {"pending": 0, "active": 1, "suspended": 2}
    out.sort(key=lambda x: (order.get(x.get("status"), 9), -int(x.get("id") or 0)))
    return out


def list_listings(owner_user_id=None):
    params = {"order": "updated_at.desc,id.desc"}
    if owner_user_id is not None:
        params["owner_user_id"] = f"eq.{int(owner_user_id)}"
    rows = _req("GET", "listings", params=params)
    return [crypto_store.decrypt_listing_row(r) for r in (rows or [])]


def get_listing(lid: int):
    rows = _req("GET", "listings", params={"id": f"eq.{int(lid)}", "limit": "1"})
    return crypto_store.decrypt_listing_row(rows[0]) if rows else None


def create_listing(data: dict):
    # [2026.12.31.16] .62 2번 — private_memo · owner_info/buyer_tenant_info 성명·연락처 암호화 저장
    data_enc = crypto_store.encrypt_listing_payload(data)
    try:
        rows = _req("POST", "listings", json_body=data_enc, prefer="return=representation")
        return crypto_store.decrypt_listing_row(rows[0]) if rows else None
    except Exception as e:
        if "extra_json" in str(e) and "extra_json" in data_enc:
            slim = {k: v for k, v in data_enc.items() if k != "extra_json"}
            rows = _req("POST", "listings", json_body=slim, prefer="return=representation")
            return crypto_store.decrypt_listing_row(rows[0]) if rows else None
        raise


def update_listing(lid: int, patch: dict):
    patch_enc = crypto_store.encrypt_listing_payload(patch)
    try:
        rows = _req("PATCH", "listings", params={"id": f"eq.{int(lid)}"}, json_body=patch_enc, prefer="return=representation")
        return crypto_store.decrypt_listing_row(rows[0]) if rows else None
    except Exception as e:
        if "extra_json" in str(e) and "extra_json" in patch_enc:
            slim = {k: v for k, v in patch_enc.items() if k != "extra_json"}
            rows = _req("PATCH", "listings", params={"id": f"eq.{int(lid)}"}, json_body=slim, prefer="return=representation")
            return crypto_store.decrypt_listing_row(rows[0]) if rows else None
        raise


def delete_listing(lid: int):
    _req("DELETE", "listings", params={"id": f"eq.{int(lid)}"}, prefer="return=minimal")


# ── [2026.12.28.1] 분석 리포트 30일 임시 보관함(analysis_reports) ──────────────────────
#   Supabase 테이블이 없으면 _req 가 RuntimeError("PGRST205 …") 를 던지고, app.py 가 SQLite 로 폴백한다.
def list_analysis_reports(user_id: int, pnu: str = ""):
    params = {"user_id": f"eq.{int(user_id)}", "order": "updated_at.desc,id.desc"}
    if pnu:
        params["pnu"] = f"eq.{pnu}"
    return _req("GET", "analysis_reports", params=params)


def get_analysis_report(rid: int):
    rows = _req("GET", "analysis_reports", params={"id": f"eq.{int(rid)}", "limit": "1"})
    return rows[0] if rows else None


def create_analysis_report(data: dict):
    rows = _req("POST", "analysis_reports", json_body=data, prefer="return=representation")
    return rows[0] if rows else None


def update_analysis_report(rid: int, patch: dict):
    rows = _req("PATCH", "analysis_reports", params={"id": f"eq.{int(rid)}"}, json_body=patch, prefer="return=representation")
    return rows[0] if rows else None


def delete_analysis_report(rid: int):
    _req("DELETE", "analysis_reports", params={"id": f"eq.{int(rid)}"}, prefer="return=minimal")


def purge_expired_analysis_reports(user_id: int, now_epoch: int):
    """임시 보관(매물 미연결)이면서 만료 시각을 지난 리포트를 자동 정리한다."""
    _req(
        "DELETE",
        "analysis_reports",
        params={
            "user_id": f"eq.{int(user_id)}",
            "listing_id": "is.null",
            "expires_at": f"lt.{int(now_epoch)}",
        },
        prefer="return=minimal",
    )


def count_user_listings(uid: int) -> int:
    rows = _req("GET", "listings", params={"select": "id", "owner_user_id": f"eq.{int(uid)}"})
    return len(rows or [])


def delete_user(uid: int):
    revoke_user_sessions(uid)
    try:
        _req("DELETE", "analysis_reports", params={"user_id": f"eq.{int(uid)}"}, prefer="return=minimal")
    except Exception:
        pass
    delete_user_identities(uid)
    _req("DELETE", "users", params={"id": f"eq.{int(uid)}"}, prefer="return=minimal")


def get_app_setting(key: str, default=None):
    """[2026.12.28.7] 전역 앱 설정 한 건 읽기(app_settings). 없거나 실패하면 default."""
    try:
        rows = _req("GET", "app_settings", params={"select": "v", "k": f"eq.{key}", "limit": "1"})
    except Exception:
        return default
    if not rows:
        return default
    try:
        return rows[0].get("v")
    except Exception:
        return default


def set_app_setting(key: str, value: str) -> bool:
    """[2026.12.28.7] 전역 앱 설정 저장(app_settings upsert). 실패 시 False."""
    try:
        _req(
            "POST", "app_settings",
            params={"on_conflict": "k"},
            json_body={"k": str(key), "v": str(value)},
            prefer="resolution=merge-duplicates,return=minimal",
        )
        return True
    except Exception:
        return False


# ── [2026.12.31.12] .58 4번 — 사업성 분석 상세 입력 자동 저장(deck_draft)용 app_settings 보조 ──
def delete_app_setting(key: str) -> bool:
    """app_settings 한 건 삭제. 실패 시 False."""
    try:
        _req("DELETE", "app_settings", params={"k": f"eq.{key}"}, prefer="return=minimal")
        return True
    except Exception:
        return False


def list_app_settings_prefix(prefix: str):
    """key 가 prefix 로 시작하는 app_settings 행 목록 [{k, v}]. 실패 시 []."""
    try:
        rows = _req("GET", "app_settings", params={"select": "k,v", "k": f"like.{prefix}*"})
        return rows if isinstance(rows, list) else []
    except Exception:
        return []


def list_all_listings_admin():
    listings = _req("GET", "listings", params={"order": "updated_at.desc,id.desc"})
    users = _req("GET", "users", params={"select": "id,name,office_name,email"})
    umap = {u["id"]: crypto_store.decrypt_user_row(u) for u in users}
    out = []
    for l in (listings or []):
        ld = crypto_store.decrypt_listing_row(l)
        u = umap.get(ld.get("owner_user_id")) or {}
        ld["owner_name"] = u.get("name") or ""
        ld["owner_office"] = u.get("office_name") or ""
        ld["owner_email"] = u.get("email") or ""
        out.append(ld)
    return out


# ── [2026.12.31.4] .50 — 실거래 주변 캐시(nearby_trades_cache) 영구 저장소 ─────────────────────
#   · 선택 테이블 nearby_trades_cache 가 있으면 사용하고, 없으면(PGRST205/404) app_settings 폴백에 저장한다.
#   · 값은 gzip+base64 문자열(payload_b64). 메타(ts·atime·바이트·core·region)는 컬럼, 폴백에서는 인덱스 키에 둔다.
#   · 여기 함수들은 실패해도 예외를 내지 않고 None/False 를 돌려준다(캐시는 없어도 조회가 그대로 동작해야 함).
NEARBY_TABLE = "nearby_trades_cache"
NEARBY_SETTINGS_PREFIX = "nbkt-"
NEARBY_SETTINGS_INDEX_KEY = "nbkt__index"
_NEARBY_TABLE_RETRY_SEC = 600
_nearby_missing_until = 0.0


def _nearby_table_ok() -> bool:
    return time.time() >= _nearby_missing_until


def _mark_nearby_missing():
    global _nearby_missing_until
    _nearby_missing_until = time.time() + _NEARBY_TABLE_RETRY_SEC


def nearby_cache_backend() -> str:
    return "table" if _nearby_table_ok() else "settings"


def _nb_meta_from_row(r, k=None):
    return {
        "k": str(k if k is not None else (r.get("k") or "")),
        "ts": float(r.get("ts") or 0),
        "atime": float(r.get("atime") or 0),
        "rb": int(r.get("raw_bytes") or 0),
        "sb": int(r.get("stored_bytes") or 0),
        "core": bool(r.get("is_core")),
        "rg": str(r.get("region") or ""),
    }


def _nb_settings_index_read() -> dict:
    try:
        rows = _req("GET", "app_settings", params={"select": "v", "k": f"eq.{NEARBY_SETTINGS_INDEX_KEY}", "limit": "1"})
        if rows:
            idx = json.loads(rows[0].get("v") or "{}")
            if isinstance(idx, dict):
                return idx
    except Exception:
        pass
    return {}


def _nb_settings_index_write(idx: dict) -> bool:
    try:
        _req(
            "POST", "app_settings",
            params={"on_conflict": "k"},
            json_body={"k": NEARBY_SETTINGS_INDEX_KEY, "v": json.dumps(idx, ensure_ascii=False)},
            prefer="resolution=merge-duplicates,return=minimal",
        )
        return True
    except Exception:
        return False


def nearby_cache_list_meta() -> list:
    """[{k, ts, atime, rb, sb, core, rg}] — payload 는 읽지 않는다."""
    if _nearby_table_ok():
        try:
            rows = _req("GET", NEARBY_TABLE, params={"select": "k,ts,atime,raw_bytes,stored_bytes,is_core,region"})
            return [_nb_meta_from_row(r) for r in (rows or []) if isinstance(r, dict)]
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_nearby_missing()
            else:
                return []
        except Exception:
            return []
    idx = _nb_settings_index_read()
    out = []
    for k, m in idx.items():
        if isinstance(m, dict):
            out.append({
                "k": str(k),
                "ts": float(m.get("ts") or 0),
                "atime": float(m.get("atime") or 0),
                "rb": int(m.get("rb") or 0),
                "sb": int(m.get("sb") or 0),
                "core": bool(m.get("core")),
                "rg": str(m.get("rg") or ""),
            })
    return out


def nearby_cache_get(k: str):
    """{payload, ts, atime, raw_bytes, stored_bytes, is_core, region} 또는 None."""
    k = str(k or "")
    if not k:
        return None
    if _nearby_table_ok():
        try:
            rows = _req(
                "GET", NEARBY_TABLE,
                params={"select": "payload_b64,ts,atime,raw_bytes,stored_bytes,is_core,region", "k": f"eq.{k}", "limit": "1"},
            )
            if not rows:
                return None
            r = rows[0] if isinstance(rows[0], dict) else {}
            return {
                "payload": r.get("payload_b64") or "",
                "ts": float(r.get("ts") or 0),
                "atime": float(r.get("atime") or 0),
                "raw_bytes": int(r.get("raw_bytes") or 0),
                "stored_bytes": int(r.get("stored_bytes") or 0),
                "is_core": bool(r.get("is_core")),
                "region": str(r.get("region") or ""),
            }
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_nearby_missing()
            else:
                return None
        except Exception:
            return None
    try:
        rows = _req(
            "GET", "app_settings",
            params={"select": "v", "k": f"eq.{NEARBY_SETTINGS_PREFIX}{k}", "limit": "1"},
        )
        if not rows:
            return None
        env = json.loads(rows[0].get("v") or "{}")
        if not isinstance(env, dict):
            return None
        return {
            "payload": env.get("p") or "",
            "ts": float(env.get("ts") or 0),
            "atime": float(env.get("atime") or 0),
            "raw_bytes": int(env.get("rb") or 0),
            "stored_bytes": int(env.get("sb") or 0),
            "is_core": bool(env.get("core")),
            "region": str(env.get("rg") or ""),
        }
    except Exception:
        return None


def nearby_cache_put(k: str, payload_b64: str, ts: float, atime: float, raw_bytes: int, stored_bytes: int, is_core: bool, region: str = "") -> bool:
    k = str(k or "")
    if not k:
        return False
    row = {
        "k": k, "payload_b64": payload_b64, "ts": float(ts), "atime": float(atime),
        "raw_bytes": int(raw_bytes), "stored_bytes": int(stored_bytes),
        "is_core": bool(is_core), "region": str(region or ""),
    }
    if _nearby_table_ok():
        try:
            _req(
                "POST", NEARBY_TABLE, params={"on_conflict": "k"}, json_body=row,
                prefer="resolution=merge-duplicates,return=minimal",
            )
            return True
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_nearby_missing()
            else:
                return False
        except Exception:
            return False
    meta = {"ts": row["ts"], "atime": row["atime"], "rb": row["raw_bytes"], "sb": row["stored_bytes"],
            "core": 1 if row["is_core"] else 0, "rg": row["region"]}
    env = {"p": payload_b64, **meta}
    try:
        _req(
            "POST", "app_settings", params={"on_conflict": "k"},
            json_body={"k": f"{NEARBY_SETTINGS_PREFIX}{k}", "v": json.dumps(env, ensure_ascii=False)},
            prefer="resolution=merge-duplicates,return=minimal",
        )
    except Exception:
        return False
    idx = _nb_settings_index_read()
    idx[k] = meta
    _nb_settings_index_write(idx)
    return True


def nearby_cache_delete_many(keys) -> int:
    ks = [str(x) for x in (keys or []) if x]
    if not ks:
        return 0
    if _nearby_table_ok():
        try:
            _req(
                "DELETE", NEARBY_TABLE,
                params={"k": "in.(" + ",".join(ks) + ")"}, prefer="return=minimal",
            )
            return len(ks)
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_nearby_missing()
            else:
                return 0
        except Exception:
            return 0
    idx = _nb_settings_index_read()
    for k in ks:
        try:
            _req("DELETE", "app_settings", params={"k": f"eq.{NEARBY_SETTINGS_PREFIX}{k}"}, prefer="return=minimal")
        except Exception:
            pass
        idx.pop(k, None)
    _nb_settings_index_write(idx)
    return len(ks)


# ── [2026.12.31.5] .51 — 11번: 토지이음·공시지가·좌표/필지경계 30일 장기 캐시(parcel_long_cache) 영구 저장소 ─────
#   · .50 nearby_trades_cache 와 같은 구조(선택 테이블 → 없으면 app_settings 폴백 'plc-' prefix + 'plc__index')
#   · 값은 gzip+base64(payload_b64). 실패해도 예외 없이 None/False 반환(캐시는 조회 정확도에 영향 없음).
LONG_TABLE = "parcel_long_cache"
LONG_SETTINGS_PREFIX = "plc-"
LONG_SETTINGS_INDEX_KEY = "plc__index"
_LONG_TABLE_RETRY_SEC = 600
_long_missing_until = 0.0


def _long_table_ok() -> bool:
    return time.time() >= _long_missing_until


def _mark_long_missing():
    global _long_missing_until
    _long_missing_until = time.time() + _LONG_TABLE_RETRY_SEC


def long_cache_backend() -> str:
    return "table" if _long_table_ok() else "settings"


def _lc_settings_index_read() -> dict:
    try:
        rows = _req("GET", "app_settings", params={"select": "v", "k": f"eq.{LONG_SETTINGS_INDEX_KEY}", "limit": "1"})
        if rows:
            idx = json.loads(rows[0].get("v") or "{}")
            if isinstance(idx, dict):
                return idx
    except Exception:
        pass
    return {}


def _lc_settings_index_write(idx: dict) -> bool:
    try:
        _req(
            "POST", "app_settings",
            params={"on_conflict": "k"},
            json_body={"k": LONG_SETTINGS_INDEX_KEY, "v": json.dumps(idx, ensure_ascii=False)},
            prefer="resolution=merge-duplicates,return=minimal",
        )
        return True
    except Exception:
        return False


def long_cache_list_meta() -> list:
    """[{k, ts, atime, rb, sb, rg}] — payload 는 읽지 않는다."""
    if _long_table_ok():
        try:
            rows = _req("GET", LONG_TABLE, params={"select": "k,ts,atime,raw_bytes,stored_bytes,region"})
            out = []
            for r in (rows or []):
                if not isinstance(r, dict):
                    continue
                out.append({"k": str(r.get("k") or ""), "ts": float(r.get("ts") or 0), "atime": float(r.get("atime") or 0),
                            "rb": int(r.get("raw_bytes") or 0), "sb": int(r.get("stored_bytes") or 0),
                            "rg": str(r.get("region") or "")})
            return out
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_long_missing()
            else:
                return []
        except Exception:
            return []
    idx = _lc_settings_index_read()
    out = []
    for k, m in idx.items():
        if isinstance(m, dict):
            out.append({"k": str(k), "ts": float(m.get("ts") or 0), "atime": float(m.get("atime") or 0),
                        "rb": int(m.get("rb") or 0), "sb": int(m.get("sb") or 0), "rg": str(m.get("rg") or "")})
    return out


def long_cache_get(k: str):
    """{payload, ts, atime, raw_bytes, stored_bytes, region} 또는 None."""
    k = str(k or "")
    if not k:
        return None
    if _long_table_ok():
        try:
            rows = _req(
                "GET", LONG_TABLE,
                params={"select": "payload_b64,ts,atime,raw_bytes,stored_bytes,region", "k": f"eq.{k}", "limit": "1"},
            )
            if not rows:
                return None
            r = rows[0] if isinstance(rows[0], dict) else {}
            return {
                "payload": r.get("payload_b64") or "", "ts": float(r.get("ts") or 0), "atime": float(r.get("atime") or 0),
                "raw_bytes": int(r.get("raw_bytes") or 0), "stored_bytes": int(r.get("stored_bytes") or 0),
                "region": str(r.get("region") or ""),
            }
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_long_missing()
            else:
                return None
        except Exception:
            return None
    try:
        rows = _req(
            "GET", "app_settings",
            params={"select": "v", "k": f"eq.{LONG_SETTINGS_PREFIX}{k}", "limit": "1"},
        )
        if not rows:
            return None
        env = json.loads(rows[0].get("v") or "{}")
        if not isinstance(env, dict):
            return None
        return {
            "payload": env.get("p") or "", "ts": float(env.get("ts") or 0), "atime": float(env.get("atime") or 0),
            "raw_bytes": int(env.get("rb") or 0), "stored_bytes": int(env.get("sb") or 0),
            "region": str(env.get("rg") or ""),
        }
    except Exception:
        return None


def long_cache_put(k: str, payload_b64: str, ts: float, atime: float, raw_bytes: int, stored_bytes: int, region: str = "") -> bool:
    k = str(k or "")
    if not k:
        return False
    row = {"k": k, "payload_b64": payload_b64, "ts": float(ts), "atime": float(atime),
           "raw_bytes": int(raw_bytes), "stored_bytes": int(stored_bytes), "region": str(region or "")}
    if _long_table_ok():
        try:
            _req("POST", LONG_TABLE, params={"on_conflict": "k"}, json_body=row,
                 prefer="resolution=merge-duplicates,return=minimal")
            return True
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_long_missing()
            else:
                return False
        except Exception:
            return False
    meta = {"ts": row["ts"], "atime": row["atime"], "rb": row["raw_bytes"], "sb": row["stored_bytes"], "rg": row["region"]}
    env = {"p": payload_b64, **meta}
    try:
        _req(
            "POST", "app_settings", params={"on_conflict": "k"},
            json_body={"k": f"{LONG_SETTINGS_PREFIX}{k}", "v": json.dumps(env, ensure_ascii=False)},
            prefer="resolution=merge-duplicates,return=minimal",
        )
    except Exception:
        return False
    idx = _lc_settings_index_read()
    idx[k] = meta
    _lc_settings_index_write(idx)
    return True


def long_cache_delete_many(keys) -> int:
    ks = [str(x) for x in (keys or []) if x]
    if not ks:
        return 0
    if _long_table_ok():
        try:
            _req("DELETE", LONG_TABLE, params={"k": "in.(" + ",".join(ks) + ")"}, prefer="return=minimal")
            return len(ks)
        except SupabaseError as e:
            if _is_missing_table_error(e):
                _mark_long_missing()
            else:
                return 0
        except Exception:
            return 0
    idx = _lc_settings_index_read()
    for k in ks:
        try:
            _req("DELETE", "app_settings", params={"k": f"eq.{LONG_SETTINGS_PREFIX}{k}"}, prefer="return=minimal")
        except Exception:
            pass
        idx.pop(k, None)
    _lc_settings_index_write(idx)
    return len(ks)


def list_office_addresses() -> list:
    """활성 사용자(관리자 우선)의 사무소 주소 — 주력 권역 사전 적재 중심 결정용."""
    try:
        rows = _req("GET", "users", params={"select": "id,role,status,office_addr", "status": "eq.active", "order": "id.desc"})
    except Exception:
        return []
    out = [r for r in (rows or []) if isinstance(r, dict)]
    out = [crypto_store.decrypt_user_row(r) for r in out]
    out.sort(key=lambda r: (0 if (r.get("role") == "admin") else 1, -int(r.get("id") or 0)))
    return out
