"""[2026.12.31.16] .62 2번 — 개인정보 저장 암호화 · 세션 토큰 해시 단일 출처.

  · 민감 필드 암호화 (AES-128-CBC + HMAC, cryptography.fernet.Fernet)
      - 매물: `private_memo`, `extra_json.owner_info`(매도·임대인 성명/연락처),
        `extra_json.buyer_tenant_info`(매수·임차인 성명/연락처)
      - 회원: name · broker_name · office_name · reg_no · office_addr · office_phone · bio · phone
      - 암호문 접두 `enc:v1:` — 접두가 없는 기존 평문은 그대로 읽고(하위 호환) 저장할 때만 암호화한다.
      - 키: 환경변수 `BIBI_DATA_ENC_KEY` 하나만 쓴다(코드·로그·보고서에 값 금지).
        · 44자 urlsafe base64(Fernet 키)면 그대로, 아니면 SHA-256 으로 32바이트 키를 유도한다.
        · 키가 없거나 cryptography 미설치·키 오류면 평문 폴백(읽기/쓰기 장애 0) — diag() 에 enc_enabled=false.
        · 복호화 실패(다른 키) 시 암호문을 지우지 않고 원문 그대로 돌려준다(재저장 시 이미 암호문이라 유지 → 데이터 유실 0).
  · 세션 토큰 SHA-256 해시
      - DB 에는 `h:<sha256 hex>` 만 저장. 쿠키의 원문 토큰은 저장하지 않는다.
      - 기존 평문 토큰 행은 조회 시 해시 → 없으면 평문 이중 매칭 후 해시로 점진 이전(배포 직후 기존 사용자 안 튕김).
  · 로그인/검색 키인 users.email · provider_id · user_identities.email 은 조회가 깨지지 않도록 평문 유지한다
    (Supabase 테이블에 blind index 컬럼을 새로 만들 수 없고, 이메일은 로그인 필터 키다 — RLS + HTTPS + 서버 전용 키로 보호).
"""

import base64
import hashlib
import json
import os

KEY_ENV = "BIBI_DATA_ENC_KEY"
ENC_PREFIX = "enc:v1:"
TOKEN_PREFIX = "h:"

# 매물 — 암호화 대상
SENSITIVE_LISTING_FIELDS = ("private_memo",)
SENSITIVE_EXTRA_KEYS = ("owner_info", "buyer_tenant_info")
SENSITIVE_EXTRA_SUBFIELDS = ("name", "phone")

# 회원 — 암호화 대상(검색/JOIN 키가 아닌 개인정보·사무소 정보)
SENSITIVE_USER_FIELDS = (
    "name", "broker_name", "office_name", "reg_no", "office_addr", "office_phone", "bio", "phone",
)

# 실패 카운터(진단용 — 값·키는 담지 않는다)
_STATS = {"encrypt_ok": 0, "decrypt_ok": 0, "decrypt_fail": 0, "plain_passthrough": 0}

_FERNET_CACHE = {}


def _raw_key():
    return (os.environ.get(KEY_ENV) or "").strip()


def _fernet():
    """(fernet | None, reason) — 환경변수 키 기준 캐시. 키 값은 절대 노출하지 않는다."""
    raw = _raw_key()
    if not raw:
        return None, "no_key"
    if raw in _FERNET_CACHE:
        return _FERNET_CACHE[raw], ("" if _FERNET_CACHE[raw] is not None else "no_cryptography")
    try:
        from cryptography.fernet import Fernet  # 지연 임포트 — 미설치여도 앱은 평문 폴백으로 뜬다
    except Exception:
        _FERNET_CACHE[raw] = None
        return None, "no_cryptography"
    key = None
    if len(raw) == 44:
        try:
            key = raw.encode("ascii")
            Fernet(key)  # 형식 검증(32바이트 urlsafe base64)
        except Exception:
            key = None
    if key is None:
        digest = hashlib.sha256(b"bibi-data-enc-v1|" + raw.encode("utf-8")).digest()
        key = base64.urlsafe_b64encode(digest)
    try:
        f = Fernet(key)
    except Exception:
        _FERNET_CACHE[raw] = None
        return None, "bad_key"
    _FERNET_CACHE[raw] = f
    return f, "fernet"


def enc_enabled() -> bool:
    f, _ = _fernet()
    return f is not None


def diag() -> dict:
    """비밀값 없는 진단 — /api/auth/providers?diag=1 등에 그대로 내보낸다."""
    f, reason = _fernet()
    return {
        "enc_enabled": f is not None,
        "key_present": bool(_raw_key()),
        "key_env": KEY_ENV,
        "cipher": "fernet" if f is not None else (reason or "disabled"),
        "prefix": ENC_PREFIX,
        "token_hash": "sha256",
        "token_prefix": TOKEN_PREFIX,
        "stats": dict(_STATS),
    }


def reset_cache():
    _FERNET_CACHE.clear()


# ── 텍스트 암·복호화 ──────────────────────────────────────────────────────────
def is_encrypted(v) -> bool:
    return isinstance(v, str) and v.startswith(ENC_PREFIX)


def encrypt_text(v):
    """평문 → `enc:v1:<token>`. 빈 값·이미 암호문·키 미설정·오류는 그대로 돌려준다(쓰기 장애 0)."""
    if not isinstance(v, str) or v == "" or is_encrypted(v):
        return v
    f, _ = _fernet()
    if f is None:
        _STATS["plain_passthrough"] += 1
        return v
    try:
        tok = f.encrypt(v.encode("utf-8")).decode("ascii")
        _STATS["encrypt_ok"] += 1
        return ENC_PREFIX + tok
    except Exception:
        _STATS["plain_passthrough"] += 1
        return v


def decrypt_text(v):
    """`enc:v1:<token>` → 평문. 평문이면 그대로. 키 없음·복호화 실패면 암호문을 그대로 돌려준다(유실 0)."""
    if not isinstance(v, str) or not is_encrypted(v):
        return v
    f, _ = _fernet()
    if f is None:
        _STATS["decrypt_fail"] += 1
        return v
    try:
        out = f.decrypt(v[len(ENC_PREFIX):].encode("ascii")).decode("utf-8")
        _STATS["decrypt_ok"] += 1
        return out
    except Exception:
        _STATS["decrypt_fail"] += 1
        return v


def _row_to_dict(row):
    if row is None:
        return None
    if isinstance(row, dict):
        return dict(row)
    try:
        if hasattr(row, "keys"):
            return {k: row[k] for k in row.keys()}
    except Exception:
        pass
    return row


# ── 매물 ─────────────────────────────────────────────────────────────────────
def _extra_transform(raw, fn):
    """extra_json(JSON 문자열 또는 dict)을 파싱해 owner_info·buyer_tenant_info 의 name·phone 만 변환."""
    was_str = isinstance(raw, str)
    obj = None
    if isinstance(raw, dict):
        obj = dict(raw)
    elif was_str and raw.strip():
        try:
            parsed = json.loads(raw)
            obj = dict(parsed) if isinstance(parsed, dict) else None
        except Exception:
            obj = None
    if obj is None:
        return raw
    changed = False
    for key in SENSITIVE_EXTRA_KEYS:
        info = obj.get(key)
        if isinstance(info, dict):
            ni = dict(info)
            for sf in SENSITIVE_EXTRA_SUBFIELDS:
                if sf in ni and isinstance(ni[sf], str):
                    nv = fn(ni[sf])
                    if nv != ni[sf]:
                        ni[sf] = nv
                        changed = True
            obj[key] = ni
    if not changed:
        return raw
    return json.dumps(obj, ensure_ascii=False) if was_str else obj


def encrypt_extra_json(raw):
    return _extra_transform(raw, encrypt_text)


def decrypt_extra_json(raw):
    return _extra_transform(raw, decrypt_text)


def encrypt_listing_payload(payload):
    """매물 INSERT/UPDATE payload 사본 — private_memo·extra_json 민감 하위 필드 암호화."""
    if not isinstance(payload, dict):
        return payload
    out = dict(payload)
    for k in SENSITIVE_LISTING_FIELDS:
        if k in out and isinstance(out[k], str):
            out[k] = encrypt_text(out[k])
    if "extra_json" in out and out["extra_json"] is not None:
        out["extra_json"] = encrypt_extra_json(out["extra_json"])
    return out


def decrypt_listing_row(row):
    """매물 행(sqlite3.Row/dict) → dict 사본. private_memo·extra_json 민감 하위 필드 복호화."""
    d = _row_to_dict(row)
    if not isinstance(d, dict):
        return d
    for k in SENSITIVE_LISTING_FIELDS:
        if k in d and isinstance(d[k], str):
            d[k] = decrypt_text(d[k])
    if "extra_json" in d and d["extra_json"] is not None:
        d["extra_json"] = decrypt_extra_json(d["extra_json"])
    # 관리자 목록 JOIN 컬럼
    for k in ("owner_name", "owner_office"):
        if k in d and isinstance(d[k], str):
            d[k] = decrypt_text(d[k])
    return d


# ── 회원 ─────────────────────────────────────────────────────────────────────
def encrypt_user_payload(payload):
    """users INSERT/UPDATE payload 사본 — 민감 회원 필드 암호화."""
    if not isinstance(payload, dict):
        return payload
    out = dict(payload)
    for k in SENSITIVE_USER_FIELDS:
        if k in out and isinstance(out[k], str):
            out[k] = encrypt_text(out[k])
    return out


def decrypt_user_row(row):
    """users 행(sqlite3.Row/dict) → dict 사본 — 민감 회원 필드 복호화(평문은 그대로)."""
    d = _row_to_dict(row)
    if not isinstance(d, dict):
        return d
    for k in SENSITIVE_USER_FIELDS:
        if k in d and isinstance(d[k], str):
            d[k] = decrypt_text(d[k])
    return d


def decrypt_user_rows(rows):
    return [decrypt_user_row(r) for r in (rows or [])]


# ── 세션 토큰 SHA-256 ────────────────────────────────────────────────────────
def hash_token(token):
    """쿠키 원문 토큰 → `h:<sha256 hex>` (DB 저장용)."""
    if not token:
        return ""
    s = str(token)
    if s.startswith(TOKEN_PREFIX):
        return s
    return TOKEN_PREFIX + hashlib.sha256(s.encode("utf-8")).hexdigest()


def is_hashed_token(v) -> bool:
    return isinstance(v, str) and v.startswith(TOKEN_PREFIX) and len(v) == len(TOKEN_PREFIX) + 64


def token_lookup_keys(token):
    """조회 후보 — [해시, 원문(구 평문 세션 하위 호환)]."""
    if not token:
        return []
    s = str(token)
    if is_hashed_token(s):
        return [s]
    return [hash_token(s), s]
