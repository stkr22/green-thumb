"""Request/response schemas for users and the /auth/me endpoints."""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import StringConstraints
from sqlmodel import Field, SQLModel

from greenthumb.models import AuthKind


class UserRead(SQLModel):
    """Public profile of the current user, including notification preferences."""

    id: uuid.UUID
    email: str
    display_name: str
    ntfy_enabled: bool
    ntfy_topic_override: str | None
    created_at: datetime


class UserUpdate(SQLModel):
    """Mutable user preferences; identity fields come from OIDC and are read-only."""

    # NOT NULL columns are typed non-optional with a None default: omitting the
    # field leaves it unchanged, while an explicit null is a 422 instead of an
    # IntegrityError. Nullable columns keep `| None` so null clears them.
    ntfy_enabled: bool = Field(default=None)
    ntfy_topic_override: str | None = None


class AuthSessionRead(SQLModel):
    """A signed-in browser or an API token."""

    id: uuid.UUID
    kind: AuthKind
    label: str
    created_at: datetime
    last_used_at: datetime | None
    expires_at: datetime
    # The browser making this request.
    current: bool


class ApiTokenCreate(SQLModel):
    """Request for a new API token."""

    # Required: a list of anonymous tokens would leave you guessing which to revoke.
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class ApiTokenRead(SQLModel):
    """A freshly minted API token. Shown once; the server keeps no copy."""

    token: str
