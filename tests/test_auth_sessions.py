"""Revoking single sessions and API tokens, and logging out server-side."""

import uuid
from datetime import timedelta

import httpx
import pytest
from joserfc import jwt
from joserfc.jwk import OctKey
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from greenthumb.auth.oidc import OIDCClient
from greenthumb.auth.session import SESSION_COOKIE_NAME, verify_token
from greenthumb.auth.store import describe_device, issue_api_token, issue_browser_session
from greenthumb.config import get_settings
from greenthumb.models import AuthKind, AuthSession, User
from greenthumb.models.base import utcnow


async def status_with_cookie(client: httpx.AsyncClient, token: str) -> int:
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, token)
    return (await client.get("/auth/me")).status_code


async def status_with_bearer(client: httpx.AsyncClient, token: str) -> int:
    client.cookies.clear()
    return (await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})).status_code


async def test_revoking_one_session_leaves_the_others(client: httpx.AsyncClient, session: AsyncSession, user: User):
    lost = await issue_browser_session(session, user.id)
    api_token = await issue_api_token(session, user.id, "script")
    own = client.cookies[SESSION_COOKIE_NAME]

    assert (await client.delete(f"/auth/sessions/{verify_token(lost, AuthKind.BROWSER)}")).status_code == 204

    assert await status_with_cookie(client, lost) == 401
    assert await status_with_cookie(client, own) == 200
    assert await status_with_bearer(client, api_token) == 200


async def test_revoking_one_api_token_leaves_the_others(client: httpx.AsyncClient, session: AsyncSession, user: User):
    leaked = await issue_api_token(session, user.id, "leaked")
    other = await issue_api_token(session, user.id, "other")
    own = client.cookies[SESSION_COOKIE_NAME]

    assert (await client.delete(f"/auth/sessions/{verify_token(leaked, AuthKind.API)}")).status_code == 204

    assert await status_with_bearer(client, leaked) == 401
    assert await status_with_bearer(client, other) == 200
    assert await status_with_cookie(client, own) == 200


async def test_logout_invalidates_a_copied_cookie(
    client: httpx.AsyncClient, session: AsyncSession, user: User, monkeypatch: pytest.MonkeyPatch
):
    async def end_session_url(_self: OIDCClient) -> str:
        return "http://frontend.test"

    monkeypatch.setattr(OIDCClient, "build_end_session_url", end_session_url)
    copied = client.cookies[SESSION_COOKIE_NAME]
    other_device = await issue_browser_session(session, user.id)

    response = await client.get("/auth/logout", follow_redirects=False)

    assert response.status_code == 302
    assert f'{SESSION_COOKIE_NAME}=""; expires=' in response.headers["set-cookie"]
    assert await status_with_cookie(client, copied) == 401
    assert await status_with_cookie(client, other_device) == 200
    # Without a usable cookie, logging out still just redirects.
    client.cookies.clear()
    assert (await client.get("/auth/logout", follow_redirects=False)).status_code == 302


async def test_other_users_sessions_are_hidden_and_untouchable(client: httpx.AsyncClient, session: AsyncSession):
    other = User(oidc_sub="oidc|other", email="other@example.com", display_name="Other")
    session.add(other)
    await session.commit()
    theirs = await issue_browser_session(session, other.id)
    their_id = str(verify_token(theirs, AuthKind.BROWSER))

    assert their_id not in [row["id"] for row in (await client.get("/auth/sessions")).json()]
    assert (await client.delete(f"/auth/sessions/{their_id}")).status_code == 404
    assert (await client.delete(f"/auth/sessions/{uuid.uuid4()}")).status_code == 404
    assert await status_with_cookie(client, theirs) == 200


async def test_list_describes_sessions_and_marks_the_current_one(
    client: httpx.AsyncClient, session: AsyncSession, user: User
):
    await issue_api_token(session, user.id, "Home Assistant")
    rows = (await client.get("/auth/sessions")).json()
    assert {(row["kind"], row["label"], row["current"]) for row in rows} == {
        ("api", "Home Assistant", False),
        ("browser", "Unknown device", True),
    }
    current = next(row for row in rows if row["current"])
    assert current["last_used_at"] is not None


async def test_token_kinds_are_not_interchangeable(client: httpx.AsyncClient, session: AsyncSession, user: User):
    own = client.cookies[SESSION_COOKIE_NAME]
    api_token = await issue_api_token(session, user.id, "script")
    assert await status_with_bearer(client, own) == 401
    assert await status_with_cookie(client, api_token) == 401


async def test_tokens_from_before_the_upgrade_are_rejected(client: httpx.AsyncClient, user: User):
    expires = int((utcnow() + timedelta(days=90)).timestamp())
    key = OctKey.import_key(get_settings().SESSION_SECRET_KEY.get_secret_value())
    old = jwt.encode({"alg": "HS256"}, {"sub": str(user.id), "purpose": "session", "exp": expires}, key)
    assert await status_with_cookie(client, old) == 401
    assert await status_with_bearer(client, old) == 401


async def test_expired_session_is_rejected_then_cleared(client: httpx.AsyncClient, session: AsyncSession, user: User):
    token = await issue_browser_session(session, user.id)
    row = await session.get_one(AuthSession, verify_token(token, AuthKind.BROWSER))
    row.expires_at = utcnow() - timedelta(seconds=1)
    session.add(row)
    await session.commit()
    assert await status_with_cookie(client, token) == 401

    await issue_browser_session(session, user.id)
    remaining = (await session.exec(select(AuthSession.id))).all()
    assert verify_token(token, AuthKind.BROWSER) not in remaining


async def test_signing_in_again_replaces_this_browsers_session(
    anon_client: httpx.AsyncClient, session: AsyncSession, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(get_settings(), "DEV_AUTH_BYPASS", True)
    await anon_client.get("/auth/dev-login", follow_redirects=False)
    first = anon_client.cookies[SESSION_COOKIE_NAME]
    await anon_client.get("/auth/dev-login", follow_redirects=False)
    assert len((await session.exec(select(AuthSession))).all()) == 1
    assert await status_with_cookie(anon_client, first) == 401


@pytest.mark.parametrize(
    ("user_agent", "expected"),
    [
        ("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox on Linux"),
        (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0",
            "Edge on Windows",
        ),
        (
            "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/140.0.0.0 Mobile Safari/537.36",
            "Chrome on Android",
        ),
        (
            "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) "
            "Version/18.0 Mobile/15E148 Safari/604.1",
            "Safari on iPhone",
        ),
        # An installed iOS web app omits "Safari".
        ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", "iPhone"),
        ("", "Unknown device"),
    ],
)
def test_describe_device(user_agent: str, expected: str):
    assert describe_device(user_agent) == expected


async def _backdate(session: AsyncSession, token: str, *, created: timedelta, expires_in: timedelta) -> AuthSession:
    row = await session.get_one(AuthSession, verify_token(token, AuthKind.BROWSER))
    row.created_at = utcnow() - created
    row.expires_at = utcnow() + expires_in
    session.add(row)
    await session.commit()
    return row


async def test_use_extends_the_session_and_its_cookie(client: httpx.AsyncClient, session: AsyncSession):
    row = await _backdate(
        session, client.cookies[SESSION_COOKIE_NAME], created=timedelta(days=20), expires_in=timedelta(days=10)
    )
    response = await client.get("/auth/me")
    assert row.expires_at > utcnow() + timedelta(days=29)
    max_age = int(response.headers["set-cookie"].split("Max-Age=")[1].split(";")[0])
    assert max_age == pytest.approx(timedelta(days=30).total_seconds(), abs=5)
    # Just renewed, so the next load leaves it alone.
    assert "set-cookie" not in (await client.get("/auth/me")).headers


async def test_extension_stops_180_days_after_login(client: httpx.AsyncClient, session: AsyncSession):
    row = await _backdate(
        session, client.cookies[SESSION_COOKIE_NAME], created=timedelta(days=175), expires_in=timedelta(days=2)
    )
    await client.get("/auth/me")
    assert row.expires_at == row.created_at + timedelta(days=180)


async def test_short_lifetimes_are_extended_too(
    client: httpx.AsyncClient, session: AsyncSession, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(get_settings(), "SESSION_MAX_AGE_SECONDS", 3600)
    row = await _backdate(
        session, client.cookies[SESSION_COOKIE_NAME], created=timedelta(hours=5), expires_in=timedelta(minutes=30)
    )
    await client.get("/auth/me")
    assert row.expires_at > utcnow() + timedelta(minutes=59)


async def test_api_tokens_are_not_extended(client: httpx.AsyncClient, session: AsyncSession, user: User):
    token = await issue_api_token(session, user.id, "script")
    row = await session.get_one(AuthSession, verify_token(token, AuthKind.API))
    row.expires_at = expires_at = utcnow() + timedelta(days=1)
    session.add(row)
    await session.commit()
    client.cookies.clear()
    response = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert "set-cookie" not in response.headers
    assert row.expires_at == expires_at
