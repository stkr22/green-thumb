"""Signed tokens (HS256 JWTs, keyed by SESSION_SECRET_KEY).

Session and API tokens only name a row in auth_sessions; validity and expiry live
there (see store.py). The signature still matters: rotating the key invalidates
everything at once. The OIDC flow token is the exception. It is self-contained
and short-lived, carrying state/nonce/PKCE verifier across the redirect to Zitadel.
"""

import logging
import uuid
from datetime import timedelta
from functools import lru_cache
from typing import Any

from joserfc import jwt
from joserfc.errors import JoseError
from joserfc.jwk import OctKey

from greenthumb.config import get_settings
from greenthumb.models import AuthKind
from greenthumb.models.base import utcnow

logger = logging.getLogger(__name__)

SESSION_COOKIE_NAME = "greenthumb_session"
FLOW_COOKIE_NAME = "greenthumb_oidc_flow"
# The OIDC round trip to Zitadel should complete well within this window.
FLOW_TOKEN_MAX_AGE_SECONDS = 600

_ALGORITHM = "HS256"
_PURPOSE_FLOW = "oidc-flow"


@lru_cache(maxsize=1)
def _signing_key() -> OctKey:
    """Return the symmetric signing key derived from SESSION_SECRET_KEY."""
    return OctKey.import_key(get_settings().SESSION_SECRET_KEY.get_secret_value())


def _encode(claims: dict[str, Any]) -> str:
    """Sign claims, stamped with the time of issue."""
    return jwt.encode({"alg": _ALGORITHM}, {**claims, "iat": int(utcnow().timestamp())}, _signing_key())


def _decode(token: str, expected_purpose: str, *, require_expiry: bool) -> dict[str, Any] | None:
    """Verify signature, expiry and purpose; return claims or None when invalid."""
    try:
        decoded = jwt.decode(token, _signing_key(), algorithms=[_ALGORITHM])
        jwt.JWTClaimsRegistry(exp={"essential": require_expiry}).validate(decoded.claims)
    except JoseError:
        logger.debug("Rejected invalid or expired %s token", expected_purpose)
        return None
    claims = dict(decoded.claims)
    if claims.get("purpose") != expected_purpose:
        return None
    return claims


def create_token(session_id: uuid.UUID, kind: AuthKind) -> str:
    """Sign a token naming an auth_sessions row.

    No expiry claim: the row holds it, so a session can be extended without
    handing the browser a different token.
    """
    return _encode({"jti": str(session_id), "purpose": kind.value})


def verify_token(token: str, kind: AuthKind) -> uuid.UUID | None:
    """Return the auth_sessions id a genuine token of this kind names, or None."""
    claims = _decode(token, kind.value, require_expiry=False)
    if claims is None:
        return None
    try:
        return uuid.UUID(str(claims.get("jti")))
    except ValueError:
        return None


def create_flow_token(state: str, nonce: str, code_verifier: str) -> str:
    """Create the short-lived token carrying CSRF state and the PKCE verifier."""
    expires_at = utcnow() + timedelta(seconds=FLOW_TOKEN_MAX_AGE_SECONDS)
    return _encode(
        {
            "purpose": _PURPOSE_FLOW,
            "state": state,
            "nonce": nonce,
            "code_verifier": code_verifier,
            "exp": int(expires_at.timestamp()),
        }
    )


def verify_flow_token(token: str) -> dict[str, str] | None:
    """Return the OIDC flow state from a valid flow token, or None."""
    claims = _decode(token, _PURPOSE_FLOW, require_expiry=True)
    if claims is None:
        return None
    return {k: str(claims[k]) for k in ("state", "nonce", "code_verifier") if k in claims}
