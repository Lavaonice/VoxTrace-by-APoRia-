from __future__ import annotations

import hashlib
import re
import threading
import time
from typing import Any

import httpx
from fastapi import Header, HTTPException, Request, status

_USER_ID_RE = re.compile(r"^[a-zA-Z0-9._:@-]{1,128}$")

# Short-lived in-memory cache of verified Supabase tokens (keyed by SHA-256 hash, never raw token).
_TOKEN_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_LOCK = threading.Lock()
_CACHE_TTL_SECONDS = 60.0


def verify_supabase_token(
    token: str,
    *,
    supabase_url: str,
    supabase_anon_key: str,
) -> dict[str, Any]:
    """
    Verify a Supabase Auth Bearer JWT directly against Supabase's /auth/v1/user endpoint.
    Works with both legacy HS256 and modern ES256 asymmetric Supabase projects without
    requiring a service_role key or JWT secret.
    """
    digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = time.monotonic()
    with _CACHE_LOCK:
        cached = _TOKEN_CACHE.get(digest)
        if cached and cached[0] > now:
            return cached[1]

    url = f"{supabase_url.rstrip('/')}/auth/v1/user"
    headers = {
        "Authorization": f"Bearer {token}",
        "apikey": supabase_anon_key,
    }
    try:
        resp = httpx.get(url, headers=headers, timeout=10.0)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service unavailable.",
        ) from exc

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Supabase session token.",
        )

    data = resp.json()
    uid = data.get("id")
    if not uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Supabase user response missing id.",
        )
    meta = data.get("user_metadata") or {}
    profile = {
        "owner_id": str(uid),
        "email": data.get("email"),
        "display_name": meta.get("full_name") or meta.get("name") or (data.get("email") or "").split("@")[0] or "Learner",
        "auth_provider": "supabase",
    }
    with _CACHE_LOCK:
        if len(_TOKEN_CACHE) > 256:
            _TOKEN_CACHE.clear()
        _TOKEN_CACHE[digest] = (now + _CACHE_TTL_SECONDS, profile)
    return profile


def get_current_auth_user(
    request: Request,
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
) -> dict[str, Any]:
    """
    Resolve authenticated learner identity server-side.
    Never accepts owner_id from a request body.

    Priority:
    1. Bearer token -> Supabase JWT verification (when SUPABASE_URL + SUPABASE_ANON_KEY set),
       or DEMO_API_TOKENS map if configured.
    2. X-User-Id header (only when ALLOW_DEV_USER_HEADER=true; used by local tests/demo switcher).
    3. Otherwise 401 if Supabase Auth is configured; 'local-demo-user' fallback only when unconfigured.
    """
    settings = request.app.state.settings
    supabase_enabled = bool(settings.supabase_url and settings.supabase_anon_key)
    token_map: dict[str, str] = settings.demo_api_tokens

    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if token_map and token in token_map:
            uid = token_map[token]
            return {"owner_id": uid, "email": None, "display_name": uid, "auth_provider": "demo_token"}
        if supabase_enabled:
            return verify_supabase_token(
                token,
                supabase_url=settings.supabase_url,
                supabase_anon_key=settings.supabase_anon_key,
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Bearer token.",
        )

    if token_map:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer token.",
        )

    if x_user_id and settings.allow_dev_user_header:
        candidate = x_user_id.strip()
        if not _USER_ID_RE.match(candidate):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid X-User-Id header format.",
            )
        return {
            "owner_id": candidate,
            "email": None,
            "display_name": candidate,
            "auth_provider": "dev_header",
        }

    if supabase_enabled:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Sign in with Supabase.",
        )

    return {
        "owner_id": "local-demo-user",
        "email": None,
        "display_name": "Local Learner",
        "auth_provider": "local_default",
    }


def get_current_owner(
    request: Request,
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
) -> str:
    return get_current_auth_user(request, authorization, x_user_id)["owner_id"]
