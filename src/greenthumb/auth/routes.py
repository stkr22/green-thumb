"""Auth routes: OIDC login/callback/logout plus the current-user profile endpoints.

Mounted at /auth (not /api/v1) because Traefik routes /auth/* to the backend and
the OIDC redirect URI points here.
"""

import logging
import secrets
import uuid

from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from greenthumb.auth import store
from greenthumb.auth.dependencies import BrowserSession, CurrentAuth, CurrentUser, SessionDep
from greenthumb.auth.oidc import OIDCError, generate_pkce_pair, get_oidc_client
from greenthumb.auth.session import (
    FLOW_COOKIE_NAME,
    FLOW_TOKEN_MAX_AGE_SECONDS,
    SESSION_COOKIE_NAME,
    create_flow_token,
    verify_flow_token,
)
from greenthumb.config import get_settings
from greenthumb.models import AuthKind, User
from greenthumb.schemas import ApiTokenCreate, ApiTokenRead, AuthSessionRead, UserRead, UserUpdate

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_session_cookie(response: Response, token: str, max_age_seconds: int) -> None:
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=max_age_seconds,
        httponly=True,
        secure=get_settings().SESSION_COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


async def _start_session(request: Request, response: Response, session: AsyncSession, user: User) -> None:
    """Sign the browser in, replacing the session it may already hold."""
    # Overwriting the cookie would leave the old session valid but unreachable,
    # and listed as a second device.
    await store.revoke_browser_token(session, request.cookies.get(SESSION_COOKIE_NAME))
    token = await store.issue_browser_session(session, user.id, request.headers.get("User-Agent", ""))
    _set_session_cookie(response, token, get_settings().SESSION_MAX_AGE_SECONDS)


@router.get("/login")
async def login() -> RedirectResponse:
    """Start the OIDC flow: stash state/nonce/PKCE in a signed cookie, redirect to Zitadel."""
    settings = get_settings()
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    code_verifier, code_challenge = generate_pkce_pair()
    try:
        authorization_url = await get_oidc_client().build_authorization_url(state, nonce, code_challenge)
    except OIDCError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e)) from e
    response = RedirectResponse(authorization_url, status_code=status.HTTP_302_FOUND)
    response.set_cookie(
        FLOW_COOKIE_NAME,
        create_flow_token(state, nonce, code_verifier),
        max_age=FLOW_TOKEN_MAX_AGE_SECONDS,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="lax",
        path="/auth",
    )
    return response


DEV_AUTH_SUB = "demo|local"


@router.get("/dev-login")
async def dev_login(request: Request, session: SessionDep) -> RedirectResponse:
    """Local-only: provision a demo user and set a session cookie, bypassing OIDC.

    Guarded by DEV_AUTH_BYPASS; returns 404 when disabled so the route is inert
    in any real deployment. Reuses a fixed oidc_sub so seeded demo data attaches
    to this user.
    """
    settings = get_settings()
    if not settings.DEV_AUTH_BYPASS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    user = (await session.exec(select(User).where(User.oidc_sub == DEV_AUTH_SUB))).first()
    if user is None:
        user = User(oidc_sub=DEV_AUTH_SUB, email=settings.DEV_AUTH_EMAIL, display_name=settings.DEV_AUTH_DISPLAY_NAME)
        session.add(user)
        await session.commit()
        await session.refresh(user)

    response = RedirectResponse(settings.FRONTEND_URL, status_code=status.HTTP_302_FOUND)
    await _start_session(request, response, session, user)
    return response


@router.get("/callback")
async def callback(request: Request, session: SessionDep) -> RedirectResponse:
    """Finish the OIDC flow: validate state, exchange the code, upsert the user, set the session."""
    settings = get_settings()
    if error := request.query_params.get("error"):
        description = request.query_params.get("error_description", "")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"OIDC error: {error} {description}")

    code = request.query_params.get("code")
    state = request.query_params.get("state")
    flow_cookie = request.cookies.get(FLOW_COOKIE_NAME)
    flow = verify_flow_token(flow_cookie) if flow_cookie else None
    if not code or not state or flow is None or flow.get("state") != state:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired login attempt")

    client = get_oidc_client()
    try:
        tokens = await client.exchange_code(code, flow["code_verifier"])
        id_token = tokens.get("id_token")
        if not id_token:
            raise OIDCError("Token response did not include an id_token")
        claims = await client.validate_id_token(id_token, flow["nonce"])
    except OIDCError as e:
        logger.warning("OIDC callback failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication failed") from e

    email = claims.get("email")
    display_name = claims.get("name") or claims.get("preferred_username")
    if (not email or not display_name) and tokens.get("access_token"):
        # Zitadel only embeds profile claims in the ID token when configured to;
        # fall back to the userinfo endpoint like the reference project does.
        userinfo = await client.fetch_userinfo(tokens["access_token"])
        email = email or userinfo.get("email")
        display_name = display_name or userinfo.get("name") or userinfo.get("preferred_username")
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not determine email; ensure the 'email' scope is granted",
        )

    oidc_sub = str(claims["sub"])
    user = (await session.exec(select(User).where(User.oidc_sub == oidc_sub))).first()
    if user is None:
        user = User(oidc_sub=oidc_sub, email=email, display_name=display_name or email)
        session.add(user)
        logger.info("Provisioned new user for sub=%s", oidc_sub)
    else:
        # Keep identity fields in sync with the IdP on every login.
        user.email = email
        user.display_name = display_name or email
    await session.commit()
    await session.refresh(user)

    response = RedirectResponse(settings.FRONTEND_URL, status_code=status.HTTP_302_FOUND)
    await _start_session(request, response, session, user)
    response.delete_cookie(FLOW_COOKIE_NAME, path="/auth")
    return response


@router.get("/logout")
async def logout(request: Request, session: SessionDep) -> RedirectResponse:
    """Revoke the session, clear its cookie and send the browser to Zitadel's end-session endpoint."""
    await store.revoke_browser_token(session, request.cookies.get(SESSION_COOKIE_NAME))
    response = RedirectResponse(await get_oidc_client().build_end_session_url(), status_code=status.HTTP_302_FOUND)
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")
    return response


@router.get("/me", response_model=UserRead)
async def read_me(
    request: Request, response: Response, current_user: CurrentUser, current: CurrentAuth, session: SessionDep
) -> User:
    """Return the current user's profile and notification preferences, and keep a browser in use signed in.

    The web app calls this on every load. Renewing in the auth dependency instead
    would lose the new cookie on routes that return their own Response (photos).
    """
    if current.kind == AuthKind.BROWSER:
        max_age_seconds = await store.renew(session, current)
        if max_age_seconds is not None:
            _set_session_cookie(response, request.cookies[SESSION_COOKIE_NAME], max_age_seconds)
    return current_user


@router.patch("/me", response_model=UserRead)
async def update_me(payload: UserUpdate, current_user: CurrentUser, session: SessionDep) -> User:
    """Update notification preferences (the only user-editable fields)."""
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(current_user, field, value)
    session.add(current_user)
    await session.commit()
    await session.refresh(current_user)
    return current_user


@router.get("/sessions", response_model=list[AuthSessionRead])
async def list_auth_sessions(current: BrowserSession, session: SessionDep) -> list[AuthSessionRead]:
    """List the current user's signed-in browsers and API tokens."""
    rows = await store.list_sessions(session, current.user_id)
    return [AuthSessionRead.model_validate(row, update={"current": row.id == current.id}) for row in rows]


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_auth_session(session_id: uuid.UUID, current: BrowserSession, session: SessionDep) -> None:
    """Revoke one of the current user's sessions or API tokens."""
    if not await store.revoke(session, current.user_id, session_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")


@router.post("/api-token", response_model=ApiTokenRead, status_code=status.HTTP_201_CREATED)
async def mint_api_token(payload: ApiTokenCreate, current: BrowserSession, session: SessionDep) -> ApiTokenRead:
    """Mint a 90-day bearer token for headless API access by the current user.

    Shown only once. Revoke it through DELETE /auth/sessions/{id}.
    """
    return ApiTokenRead(token=await store.issue_api_token(session, current.user_id, payload.name))
