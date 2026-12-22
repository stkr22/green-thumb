"""Mint a long-lived API token for a user, identified by email.

Usage: uv run python scripts/mint_api_token.py user@example.com [name]

Prints a bearer token to stdout. Send it as `Authorization: Bearer <token>` to
call the API without a browser/OIDC round trip. The name
identifies the token on the user's Profile page, where it can be revoked.
"""

import asyncio
import sys

from sqlmodel import select

from greenthumb.auth.store import issue_api_token
from greenthumb.db import dispose_engine, get_session_factory
from greenthumb.models import User


async def main(email: str, name: str) -> int:
    async with get_session_factory()() as session:
        user = (await session.exec(select(User).where(User.email == email))).first()
        token = await issue_api_token(session, user.id, name) if user else None
    await dispose_engine()
    if token is None:
        print(f"No user with email {email!r}", file=sys.stderr)
        return 1
    print(token)
    return 0


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        print(__doc__, file=sys.stderr)
        raise SystemExit(2)
    raise SystemExit(asyncio.run(main(sys.argv[1], sys.argv[2] if len(sys.argv) == 3 else "Command line")))
