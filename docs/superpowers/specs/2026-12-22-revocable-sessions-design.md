# Revocable sessions and API tokens

**Why:** sessions last only 7 days and can't be configured through the chart, and
neither a session nor an API token can be revoked without signing everyone out.

## Design (approved 2026-12-22)

- `auth_sessions` holds one row per browser session or API token. The signed
  token carries only the row's id and kind; the row decides validity and expiry.
  No row means `401`. Rotating `SESSION_SECRET_KEY` still invalidates everything.
- Cookies accept only browser sessions, `Authorization: Bearer` only API tokens.
  API tokens can't mint, list or revoke, so a leaked one can't replace itself.
- Logout deletes the row. Users list and revoke their own entries on Profile.
- Browser sessions last 30 days since last use, at most 180 days from login: Zitadel is
  only consulted at login, so an endlessly renewed session would outlive a
  removed account. API tokens stay at a fixed 90 days.
- Renewal happens in `GET /auth/me`, which the web app calls on load. A shared
  dependency can't do it: FastAPI drops a dependency's cookies when a route
  returns its own `Response`, as the photo routes do.
- The chart gets `backend.sessionMaxAgeSeconds`, rendered only when set so a value
  already in the backend Secret keeps working.

**On upgrade:** everyone signs in once and every API token must be re-issued.

## Approaches

- **Session table (chosen):** can list what exists; one primary-key lookup per request.
- **List of revoked token ids:** can't show users which sessions they have.
- **Opaque random tokens:** key rotation would stop being a sign-everyone-out switch.
- **Grace period for old API tokens (rejected):** leaves unrevocable credentials for
  up to 90 days and needs temporary code.

## Not included

Revoking a device does not remove its Web Push subscription, which belongs to the
user rather than the session. No admin UI for other users' sessions.
