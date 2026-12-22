"""Server-side record of issued sessions and API tokens.

A signed token only names a row here; the row decides whether it is still valid
and until when. That is what makes a single session or token revocable.
"""

import uuid
from collections.abc import Sequence
from datetime import timedelta

from sqlmodel import col, delete, select, update
from sqlmodel.ext.asyncio.session import AsyncSession

from greenthumb.auth.session import create_token, verify_token
from greenthumb.config import SESSION_ABSOLUTE_MAX_AGE_SECONDS, get_settings
from greenthumb.models import AuthKind, AuthSession
from greenthumb.models.base import utcnow

API_TOKEN_MAX_AGE = timedelta(days=90)
# "Last used" is shown to people, so hourly is precise enough and spares SQLite
# a write on every request.
_LAST_USED_RESOLUTION = timedelta(hours=1)

# Most specific first: Edge and Opera also claim to be Chrome, and Chrome claims
# to be Safari.
_BROWSERS = (
    ("Edg", "Edge"),
    ("OPR/", "Opera"),
    ("SamsungBrowser/", "Samsung Internet"),
    ("Firefox/", "Firefox"),
    ("FxiOS/", "Firefox"),
    ("CriOS/", "Chrome"),
    ("Chrome/", "Chrome"),
    ("Safari/", "Safari"),
)
_SYSTEMS = (
    ("iPhone", "iPhone"),
    ("iPad", "iPad"),
    ("Android", "Android"),
    ("Windows", "Windows"),
    ("CrOS", "ChromeOS"),
    ("Mac OS X", "Mac"),
    ("Linux", "Linux"),
)


def describe_device(user_agent: str) -> str:
    """Name a device well enough for its owner to recognise it in a list."""
    browser = next((name for marker, name in _BROWSERS if marker in user_agent), None)
    system = next((name for marker, name in _SYSTEMS if marker in user_agent), None)
    if browser and system:
        return f"{browser} on {system}"
    return browser or system or "Unknown device"


async def _issue(session: AsyncSession, user_id: uuid.UUID, kind: AuthKind, label: str, max_age: timedelta) -> str:
    now = utcnow()
    # Expired rows are already refused; clearing them here keeps the table small
    # without a scheduled job.
    await session.exec(delete(AuthSession).where(col(AuthSession.expires_at) <= now))
    row = AuthSession(user_id=user_id, kind=kind, label=label, created_at=now, expires_at=now + max_age)
    session.add(row)
    await session.commit()
    return create_token(row.id, kind)


async def issue_browser_session(session: AsyncSession, user_id: uuid.UUID, user_agent: str = "") -> str:
    """Record a login and return the token for its cookie."""
    max_age = timedelta(seconds=get_settings().SESSION_MAX_AGE_SECONDS)
    return await _issue(session, user_id, AuthKind.BROWSER, describe_device(user_agent), max_age)


async def issue_api_token(session: AsyncSession, user_id: uuid.UUID, name: str) -> str:
    """Record an API token and return it; it can't be shown again."""
    return await _issue(session, user_id, AuthKind.API, name, API_TOKEN_MAX_AGE)


async def authenticate(session: AsyncSession, token: str, kind: AuthKind) -> AuthSession | None:
    """Return the live session a token names, or None when invalid, expired or revoked."""
    session_id = verify_token(token, kind)
    if session_id is None:
        return None
    row = await session.get(AuthSession, session_id)
    now = utcnow()
    if row is None or row.kind != kind or row.expires_at <= now:
        return None
    if row.last_used_at is None or now - row.last_used_at >= _LAST_USED_RESOLUTION:
        # A plain UPDATE rather than an ORM flush: if the row is revoked in the
        # meantime this matches nothing instead of raising StaleDataError.
        await session.exec(update(AuthSession).where(col(AuthSession.id) == row.id).values(last_used_at=now))
        await session.commit()
    return row


async def renew(session: AsyncSession, row: AuthSession) -> int | None:
    """Extend a browser session in use; return the cookie's new max-age, or None when not due."""
    max_age = timedelta(seconds=get_settings().SESSION_MAX_AGE_SECONDS)
    now = utcnow()
    expires_at = min(now + max_age, row.created_at + timedelta(seconds=SESSION_ABSOLUTE_MAX_AGE_SECONDS))
    # Once a day is plenty; the fraction keeps lifetimes of a few days or less renewing too.
    if expires_at - row.expires_at < min(timedelta(days=1), max_age / 10):
        return None
    # Plain UPDATE for the same reason as in authenticate().
    await session.exec(update(AuthSession).where(col(AuthSession.id) == row.id).values(expires_at=expires_at))
    await session.commit()
    return int((expires_at - now).total_seconds())


async def list_sessions(session: AsyncSession, user_id: uuid.UUID) -> Sequence[AuthSession]:
    """Return the user's live sessions and API tokens, newest first."""
    query = (
        select(AuthSession)
        .where(AuthSession.user_id == user_id, col(AuthSession.expires_at) > utcnow())
        .order_by(col(AuthSession.created_at).desc())
    )
    return (await session.exec(query)).all()


async def revoke(session: AsyncSession, user_id: uuid.UUID, session_id: uuid.UUID) -> bool:
    """Revoke one of the user's own sessions or tokens; False when they have no such one."""
    row = await session.get(AuthSession, session_id)
    if row is None or row.user_id != user_id:
        return False
    await session.exec(delete(AuthSession).where(col(AuthSession.id) == session_id))
    await session.commit()
    return True


async def revoke_browser_token(session: AsyncSession, token: str | None) -> None:
    """Revoke the session a cookie names; anything unusable is already signed out."""
    session_id = verify_token(token, AuthKind.BROWSER) if token else None
    if session_id is not None:
        await session.exec(delete(AuthSession).where(col(AuthSession.id) == session_id))
        await session.commit()
