"""FastAPI dependencies for authentication."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from sqlmodel.ext.asyncio.session import AsyncSession

from greenthumb.auth.session import SESSION_COOKIE_NAME
from greenthumb.auth.store import authenticate
from greenthumb.db import get_db
from greenthumb.models import AuthKind, AuthSession, User

SessionDep = Annotated[AsyncSession, Depends(get_db)]


# CSRF defence for cookie sessions. SameSite=Lax stops cross-site form posts,
# but not requests from sibling subdomains, and the body-less or multipart
# POSTs here would not trip a JSON content-type check either. Browsers only
# attach a custom header to a credentialed cross-origin request after a CORS
# preflight, which this app never approves, so its presence proves the request
# came from our own pages. Bearer-token clients are exempt: no browser sends
# those automatically.
CSRF_HEADER = "X-Requested-With"
_UNSAFE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def _bearer_token(request: Request) -> str | None:
    """Extract the token from an `Authorization: Bearer <token>` header, if present."""
    header = request.headers.get("Authorization", "")
    return header.removeprefix("Bearer ") if header.startswith("Bearer ") else None


async def get_auth_session(request: Request, session: SessionDep) -> AuthSession:
    """Resolve the session cookie or Bearer API token to its live record; 401 when absent, invalid or revoked."""
    cookie = request.cookies.get(SESSION_COOKIE_NAME)
    token = cookie or _bearer_token(request)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    if cookie and request.method in _UNSAFE_METHODS and CSRF_HEADER not in request.headers:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Missing {CSRF_HEADER} header")
    auth_session = await authenticate(session, token, AuthKind.BROWSER if cookie else AuthKind.API)
    if auth_session is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired, revoked or invalid")
    return auth_session


CurrentAuth = Annotated[AuthSession, Depends(get_auth_session)]


async def get_browser_session(auth_session: CurrentAuth) -> AuthSession:
    """Allow only signed-in browsers.

    Managing credentials is off limits to API tokens: a leaked one could
    otherwise mint its own replacement and survive being revoked.
    """
    if auth_session.kind != AuthKind.BROWSER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="API tokens cannot manage credentials")
    return auth_session


BrowserSession = Annotated[AuthSession, Depends(get_browser_session)]


async def get_current_user(auth_session: CurrentAuth, session: SessionDep) -> User:
    """Load the user behind the current session or API token."""
    user = await session.get(User, auth_session.user_id)
    if user is None:
        # Deleting a user cascades to their sessions, so only a race gets here.
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown user")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
