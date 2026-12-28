"""Zero-dependency Supabase PostgREST adapter for bibi-map-web.

Activates automatically when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars are set.
Falls back to local SQLite otherwise.
"""

import os
import secrets
import time
import requests
from werkzeug.security import check_password_hash, generate_password_hash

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
        raise RuntimeError(f"Supabase {method} {table} failed ({resp.status_code}): {resp.text[:240]}")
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
    return {k: v for k, v in row.items() if k != "password_hash"}


def diagnose() -> dict:
    """Safe, zero-secret connectivity check for Supabase."""
    url, key = _cfg()
    if not url or not key:
        return {"enabled": False}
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
    return info


def has_any_admin() -> bool:
    rows = _req("GET", "users", params={"role": "eq.admin", "select": "id", "limit": "1"})
    return bool(rows)


def get_user(uid: int):
    rows = _req("GET", "users", params={"id": f"eq.{int(uid)}", "limit": "1"})
    return rows[0] if rows else None


def find_user_by_provider(provider: str, provider_id: str):
    rows = _req(
        "GET",
        "users",
        params={"provider": f"eq.{provider}", "provider_id": f"eq.{provider_id}", "limit": "1"},
    )
    return rows[0] if rows else None


def create_session(user_id: int) -> str:
    now = time.time()
    token = secrets.token_urlsafe(32)
    _req(
        "POST",
        "sessions",
        json_body={
            "token": token,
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
        _req("DELETE", "sessions", params={"token": f"eq.{token}"}, prefer="return=minimal")


def revoke_user_sessions(user_id: int):
    _req("DELETE", "sessions", params={"user_id": f"eq.{int(user_id)}"}, prefer="return=minimal")


def get_session_user(token: str):
    if not token:
        return None
    now = time.time()
    rows = _req(
        "GET",
        "sessions",
        params={"token": f"eq.{token}", "expires_at": f"gt.{now}", "select": "user_id", "limit": "1"},
    )
    if not rows:
        return None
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
    return rows[0] if rows else None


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
        json_body={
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
        },
        prefer="return=representation",
    )
    return (rows[0] if rows else None), None


def verify_email_login(email: str, password: str):
    email_norm = (email or "").strip().lower()
    user = find_user_by_email(email_norm)
    if not user or not user.get("password_hash"):
        return None, "이메일 또는 비밀번호가 올바르지 않습니다."
    if not check_password_hash(user["password_hash"], password or ""):
        return None, "이메일 또는 비밀번호가 올바르지 않습니다."
    return user, None


def upsert_oauth_user(provider: str, provider_id: str, email: str, name: str, avatar_url: str = "", phone: str = ""):
    pid = str(provider_id or "").strip()
    if not pid:
        raise ValueError("Missing provider_id")
    email_norm = (email or "").strip().lower()
    # [2026.12.27.7 핫픽스] users 테이블에는 phone 컬럼이 없다(실제 컬럼은 office_phone) —
    # PostgREST 가 PGRST204 "Could not find the 'phone' column" 로 거부하므로 phone 인자는
    # 호출부 시그니처 호환을 위해 받기만 하고 PATCH/POST 본문에는 절대 넣지 않는다.
    phone_norm = (phone or "").strip()  # noqa: F841 — Supabase로 전송하지 않음
    row = find_user_by_provider(provider, pid)
    ts = now_iso()
    if row:
        patch = {"last_login_at": ts}
        if email_norm and not row.get("email"):
            patch["email"] = email_norm
        if (name or "").strip():
            patch["name"] = name.strip()
        if (name or "").strip() and not row.get("broker_name"):
            patch["broker_name"] = name.strip()
        if (avatar_url or "").strip() and not row.get("profile_img"):
            patch["profile_img"] = avatar_url.strip()
        rows = _req(
            "PATCH",
            "users",
            params={"id": f"eq.{row['id']}"},
            json_body=patch,
            prefer="return=representation",
        )
        return rows[0] if rows else row

    # Link to existing user when the same email already exists (e.g., email signup -> Kakao login)
    if email_norm:
        by_email = find_user_by_email(email_norm)
        if by_email:
            patch = {"last_login_at": ts}
            if not by_email.get("name") and (name or "").strip():
                patch["name"] = name.strip()
            if not by_email.get("broker_name") and (name or "").strip():
                patch["broker_name"] = name.strip()
            if not by_email.get("profile_img") and (avatar_url or "").strip():
                patch["profile_img"] = avatar_url.strip()
            return update_user_fields(by_email["id"], patch)

    is_admin = (not has_any_admin()) or (bool(email_norm) and email_norm in ADMIN_EMAILS)
    role = "admin" if is_admin else "broker"
    status = "active" if (is_admin or AUTO_APPROVE) else "pending"
    rows = _req(
        "POST",
        "users",
        json_body={
            "provider": provider,
            "provider_id": pid,
            "email": email_norm,
            "name": (name or "").strip() or f"{provider} 사용자",
            "role": role,
            "status": status,
            "broker_name": (name or "").strip(),
            "profile_img": (avatar_url or "").strip(),
            "created_at": ts,
            "last_login_at": ts,
        },
        prefer="return=representation",
    )
    return rows[0]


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
    rows = _req("PATCH", "users", params={"id": f"eq.{int(uid)}"}, json_body=patch, prefer="return=representation")
    return rows[0] if rows else None


def list_users_with_counts():
    users = _req("GET", "users", params={"order": "id.desc"})
    listings = _req("GET", "listings", params={"select": "owner_user_id"})
    counts = {}
    for l in listings:
        oid = l.get("owner_user_id") or 0
        counts[oid] = counts.get(oid, 0) + 1
    out = []
    for u in users:
        d = public_user(u)
        d["listing_count"] = counts.get(u["id"], 0)
        out.append(d)
    order = {"pending": 0, "active": 1, "suspended": 2}
    out.sort(key=lambda x: (order.get(x.get("status"), 9), -int(x.get("id") or 0)))
    return out


def list_listings(owner_user_id=None):
    params = {"order": "updated_at.desc,id.desc"}
    if owner_user_id is not None:
        params["owner_user_id"] = f"eq.{int(owner_user_id)}"
    return _req("GET", "listings", params=params)


def get_listing(lid: int):
    rows = _req("GET", "listings", params={"id": f"eq.{int(lid)}", "limit": "1"})
    return rows[0] if rows else None


def create_listing(data: dict):
    try:
        rows = _req("POST", "listings", json_body=data, prefer="return=representation")
        return rows[0] if rows else None
    except Exception as e:
        if "extra_json" in str(e) and "extra_json" in data:
            slim = {k: v for k, v in data.items() if k != "extra_json"}
            rows = _req("POST", "listings", json_body=slim, prefer="return=representation")
            return rows[0] if rows else None
        raise


def update_listing(lid: int, patch: dict):
    try:
        rows = _req("PATCH", "listings", params={"id": f"eq.{int(lid)}"}, json_body=patch, prefer="return=representation")
        return rows[0] if rows else None
    except Exception as e:
        if "extra_json" in str(e) and "extra_json" in patch:
            slim = {k: v for k, v in patch.items() if k != "extra_json"}
            rows = _req("PATCH", "listings", params={"id": f"eq.{int(lid)}"}, json_body=slim, prefer="return=representation")
            return rows[0] if rows else None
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


def list_all_listings_admin():
    listings = _req("GET", "listings", params={"order": "updated_at.desc,id.desc"})
    users = _req("GET", "users", params={"select": "id,name,office_name,email"})
    umap = {u["id"]: u for u in users}
    for l in listings:
        u = umap.get(l.get("owner_user_id")) or {}
        l["owner_name"] = u.get("name") or ""
        l["owner_office"] = u.get("office_name") or ""
        l["owner_email"] = u.get("email") or ""
    return listings
