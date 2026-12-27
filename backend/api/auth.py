from __future__ import annotations

import re

from fastapi import Header, HTTPException, Request, status

_USER_ID_RE = re.compile(r"^[a-zA-Z0-9._:@-]{1,128}$")


def get_current_owner(
    request: Request,
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
) -> str:
    """
    Resolve authenticated learner identity server-side.
    Never accepts owner_id from a request body.

    - If DEMO_API_TOKENS is configured, requires a matching Bearer token.
    - Otherwise (local MVP development), accepts X-User-Id or falls back to 'local-demo-user'.
    """
    settings = request.app.state.settings
    token_map: dict[str, str] = settings.demo_api_tokens

    if token_map:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing Bearer token.",
            )
        token = authorization.split(" ", 1)[1].strip()
        owner = token_map.get(token)
        if not owner:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Bearer token.",
            )
        return owner

    if x_user_id:
        candidate = x_user_id.strip()
        if not _USER_ID_RE.match(candidate):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid X-User-Id header format.",
            )
        return candidate

    return "local-demo-user"
