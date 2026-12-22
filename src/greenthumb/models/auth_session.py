"""Issued login sessions and API tokens."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import Column
from sqlmodel import Field, SQLModel

from greenthumb.models.base import utc_datetime_type, utcnow


class AuthKind(StrEnum):
    """What a credential is for; also decides how it may be presented."""

    BROWSER = "browser"
    API = "api"


class AuthSession(SQLModel, table=True):
    """One credential that is currently allowed in.

    Existence is validity: revoking deletes the row. The row stores no token, so
    a leaked database backup can't be used to sign in.
    """

    __tablename__ = "auth_sessions"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    # Plain string column, not a SQL enum: see ScheduleKind in models/reminder.py.
    kind: str
    # Device description for browsers, user-chosen name for API tokens.
    label: str
    created_at: datetime = Field(default_factory=utcnow, sa_column=Column(utc_datetime_type(), nullable=False))
    last_used_at: datetime | None = Field(default=None, sa_column=Column(utc_datetime_type(), nullable=True))
    expires_at: datetime = Field(sa_column=Column(utc_datetime_type(), nullable=False))
