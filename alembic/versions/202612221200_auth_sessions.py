"""Add auth_sessions so single sessions and API tokens can be revoked.

Tokens issued before this have no row and stop working: users sign in again and
API tokens must be re-issued.

Revision ID: 0008_auth_sessions
Revises: 0007_annual_window
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from greenthumb.models.base import utc_datetime_type

revision: str = "0008_auth_sessions"
down_revision: str | None = "0007_annual_window"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create auth_sessions."""
    op.create_table(
        "auth_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("label", sa.String(), nullable=False),
        sa.Column("created_at", utc_datetime_type(), nullable=False),
        sa.Column("last_used_at", utc_datetime_type(), nullable=True),
        sa.Column("expires_at", utc_datetime_type(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_auth_sessions_user_id", "auth_sessions", ["user_id"])


def downgrade() -> None:
    """Drop auth_sessions."""
    op.drop_index("ix_auth_sessions_user_id", table_name="auth_sessions")
    op.drop_table("auth_sessions")
