"""Bearer-token auth with API tokens."""

import httpx
import pytest
from sqlmodel.ext.asyncio.session import AsyncSession

from greenthumb.auth.store import issue_api_token
from greenthumb.models import User


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def test_bearer_token_authenticates(anon_client: httpx.AsyncClient, session: AsyncSession, user: User) -> None:
    token = await issue_api_token(session, user.id, "script")
    response = await anon_client.get("/api/v1/plants", headers=bearer(token))
    assert response.status_code == 200


@pytest.mark.parametrize("header", ["Bearer not-a-real-token", "Bearer ", "Basic abc"])
async def test_invalid_bearer_rejected(anon_client: httpx.AsyncClient, header: str) -> None:
    response = await anon_client.get("/api/v1/plants", headers={"Authorization": header})
    assert response.status_code == 401


async def test_minted_token_works_for_current_user(client: httpx.AsyncClient, user: User) -> None:
    minted = await client.post("/auth/api-token", json={"name": "Home Assistant"})
    assert minted.status_code == 201
    # Drop the cookie so only the token can be what authenticates.
    client.cookies.clear()
    me = await client.get("/auth/me", headers=bearer(minted.json()["token"]))
    assert me.json()["id"] == str(user.id)


@pytest.mark.parametrize("name", ["", "   ", "x" * 101])
async def test_token_needs_a_usable_name(client: httpx.AsyncClient, name: str) -> None:
    assert (await client.post("/auth/api-token", json={"name": name})).status_code == 422


async def test_mint_endpoint_requires_auth(anon_client: httpx.AsyncClient) -> None:
    response = await anon_client.post("/auth/api-token", json={"name": "script"})
    assert response.status_code == 401


async def test_api_token_cannot_manage_credentials(
    anon_client: httpx.AsyncClient, session: AsyncSession, user: User
) -> None:
    # A leaked token must not be able to mint its own replacement.
    headers = bearer(await issue_api_token(session, user.id, "leaked"))
    assert (await anon_client.post("/auth/api-token", json={"name": "copy"}, headers=headers)).status_code == 403
    assert (await anon_client.get("/auth/sessions", headers=headers)).status_code == 403
    assert (await anon_client.delete(f"/auth/sessions/{user.id}", headers=headers)).status_code == 403
