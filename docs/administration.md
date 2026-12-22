# Administration

Running and operating Green Thumb: configuration, external-service setup,
backups, migrations, monitoring, security, and troubleshooting. For deployment
mechanics see [setup.md](setup.md).

## Configuration reference

All configuration comes from environment variables (validated by
pydantic-settings in `src/greenthumb/config.py`). In production these are
supplied by the `green-thumb-backend` Kubernetes secret; locally via a `.env`
file in the working directory (template: `.env.example`). `GREENTHUMB_ENV_FILE`
points at a different file; set it empty to read none (the e2e backend does).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | no | `sqlite+aiosqlite:///./greenthumb.db` | SQLite URL. Production uses an absolute path on the PVC: `sqlite+aiosqlite:////data/greenthumb.db` (note four slashes) |
| `OIDC_ISSUER_URL` | yes¹ | — | Zitadel issuer, e.g. `https://auth.example.com` |
| `OIDC_CLIENT_ID` | yes¹ | — | Zitadel application client ID |
| `OIDC_CLIENT_SECRET` | yes¹ | — | Zitadel application client secret |
| `OIDC_REDIRECT_URI` | yes¹ | — | Must match the app registration, e.g. `https://plants.example.com/auth/callback` |
| `SESSION_SECRET_KEY` | **yes** | — | Random secret (at least 32 characters) used to sign session cookies and API tokens (HS256); the app refuses to start without it. Generate with `openssl rand -hex 32` |
| `SESSION_COOKIE_SECURE` | no | `true` | Set `false` only for plain-HTTP local dev |
| `SESSION_MAX_AGE_SECONDS` | no | `2592000` (30 days) | How long a browser stays signed in without being used (60 seconds to 180 days). Use extends it, up to 180 days after login. Helm: `backend.sessionMaxAgeSeconds` |
| `FRONTEND_URL` | yes | `http://localhost:5173` | Where login/logout redirect back to |
| `NTFY_URL` | no | — | ntfy server URL; notifications are skipped if unset |
| `NTFY_TOPIC` | no | `greenthumb` | Default notification topic |
| `NTFY_TOKEN` | no | — | ntfy bearer access token (see [ntfy](#ntfy-push-notifications)) |
| `VAPID_PRIVATE_KEY` | no | — | Base64url EC private key enabling Web Push (see [Web Push](#web-push-notifications)); Web Push is disabled if unset |
| `VAPID_SUBJECT` | no | `mailto:admin@example.com` | Contact URI sent to browser push services; set it to a real address |
| `REMINDER_CHECK_INTERVAL_SECONDS` | no | `3600` | How often the reminder loop runs (min 60) |
| `HEMISPHERE` | no | `north` | `north` or `south`; which months count as which season for [seasonal care](user-guide.md#seasonal-care) |
| `LOG_LEVEL` | no | `INFO` | Python log level |
| `DEV_AUTH_BYPASS` | no | `false` | **Local only.** Enables `GET /auth/dev-login`; see [below](#dev-login-bypass-local-only) |
| `DEV_AUTH_EMAIL` | no | `demo@example.com` | Demo user email when the bypass is on |
| `DEV_AUTH_DISPLAY_NAME` | no | `Demo Gardener` | Demo user name when the bypass is on |

¹ Required for real login. The app will start without them, but `/auth/login`
returns `503` until they're set (or use the dev-login bypass).

## Zitadel (OIDC) setup

Green Thumb performs the full OIDC authorization-code flow with PKCE itself —
no auth proxy. Create an application in your Zitadel project:

- **Application type:** Web (confidential — the backend holds the secret)
- **Grant type:** Authorization Code (PKCE is also sent; leave it enabled)
- **Authentication method:** **POST** (`client_secret_post`). This must match —
  Zitadel's default is *Basic*, which causes the token exchange to fail with
  `invalid_client`.
- **Redirect URI:** your callback, exactly. Production:
  `https://plants.example.com/auth/callback`. Local same-origin dev:
  `http://localhost:5173/auth/callback`.
- **Post-logout redirect URI:** your `FRONTEND_URL`.
- **Development mode (allow http):** enable only for local HTTP testing.

The app requests the scopes `openid profile email`. Email is read from the ID
token, falling back to the userinfo endpoint if absent. Map those into:

- `OIDC_ISSUER_URL` (no trailing slash needed — it's normalised)
- `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`

Endpoints (authorize, token, JWKS, userinfo, end-session) are discovered
automatically from `{issuer}/.well-known/openid-configuration`, so only the
issuer is needed.

### Verifying the integration

```bash
# Discovery is reachable from the backend's network:
curl -s https://auth.example.com/.well-known/openid-configuration | jq '.issuer, .token_endpoint'

# /auth/login builds a correct authorize redirect (no credentials needed):
curl -s -o /dev/null -D - http://localhost:8000/auth/login | grep -i location
```

The redirect should point at the issuer's `authorize` endpoint with your
`client_id`, the registered `redirect_uri`, `scope=openid profile email`, and a
PKCE `code_challenge`. A successful browser login logs (at `INFO`):

```
POST .../oauth/v2/token  200 OK
Provisioned new user for sub=...
GET /auth/callback?...    302 Found
GET /auth/me              200 OK
```

## ntfy push notifications

Notifications use [ntfy](https://ntfy.sh). Set `NTFY_URL` and `NTFY_TOPIC`; for
an authenticated ntfy server, set `NTFY_TOKEN`.

- **Authentication:** only **bearer access tokens** are supported. Create one in
  ntfy (`ntfy token add <user>`) and set it as `NTFY_TOKEN`; it's sent as
  `Authorization: Bearer <token>`.
- **HTTP Basic auth (username/password) is not supported.** Use an access token
  instead. (If you need Basic auth, it would require a small code change in
  `services/ntfy.py`.)
- **Per-user topics:** each user can set a topic override on their Profile page;
  notifications for that user go to their topic instead of `NTFY_TOPIC`.

Notification delivery never blocks the app — failures are logged and ignored, so
a down ntfy server won't break care logging or the reminder loop. Users can
verify their own setup with **Send test notification** on the Profile page;
operators can check the server config the same way (it returns `502` if ntfy
rejects the publish).

## Web Push notifications

As an alternative (or addition) to ntfy, Green Thumb can deliver reminders as
native browser notifications via the Web Push API — no extra app needed. The
backend pushes directly to the browser vendors' push services, so it only
needs outbound HTTPS; nothing new has to be reachable from the internet.

Setup:

1. Generate a VAPID private key and set it as `VAPID_PRIVATE_KEY`:

   ```bash
   uv run python -c "
   import base64
   from py_vapid import Vapid
   v = Vapid(); v.generate_keys()
   raw = v.private_key.private_numbers().private_value.to_bytes(32, 'big')
   print(base64.urlsafe_b64encode(raw).rstrip(b'=').decode())"
   ```

   The public key is derived from it at runtime, so there is no second value
   to keep in sync.

2. Set `VAPID_SUBJECT` to a contact URI for the operator, e.g.
   `mailto:you@example.com`.

3. Each user enables notifications per device with **Enable on this device**
   on their Profile page. On iOS the app must be installed to the home screen
   first (Safari only allows push for installed web apps).

Subscriptions whose endpoint has died (permission revoked, site data cleared)
are pruned automatically when a push to them returns `404`/`410`. The app must
be served over HTTPS for service workers — and therefore push — to work.

## Database & backups

The entire application state is one SQLite file (including photos, stored as
BLOBs). The engine runs in WAL mode with foreign keys enforced and a busy
timeout (set on connect in `db.py`).

Photo uploads are capped at 15 MB by the app, but the multipart body is spooled
to a temp file before that check runs. Cap the request body at the ingress as
well (for example Traefik's `buffering` middleware with `maxRequestBodyBytes`)
so an oversized upload is refused before it reaches the pod.

### Backups

Because photos are inline, the file can grow; prefer streaming backups over
plain copies as it does:

- **PVC snapshots** — snapshot the `green-thumb-data` volume on a schedule
  (simplest if your storage supports it).
- **[Litestream](https://litestream.io)** — run as a sidecar to stream the WAL
  to object storage continuously (supports point-in-time restore).
- **Manual / ad-hoc** — use SQLite's online backup so you copy a consistent
  snapshot even while the app is running:
  ```bash
  # inside the backend container/pod, /data is the volume
  sqlite3 /data/greenthumb.db ".backup '/data/backup-$(date +%F).db'"
  ```
  Then copy the backup file off the volume (`kubectl cp`).

### Restore

Stop the backend (scale the Deployment to 0), replace `/data/greenthumb.db` (and
remove stale `-wal`/`-shm` files) with your backup, then scale back up. The
migration initContainer will no-op if the schema is already current.

## Migrations

Schema changes are managed with Alembic. The production initContainer runs
`alembic upgrade head` before the app starts on every rollout.

```bash
uv run alembic upgrade head                       # apply pending migrations
uv run alembic revision --autogenerate -m "..."   # author a new migration
uv run alembic downgrade -1                        # roll back one (if needed)
```

SQLite cannot `ALTER` columns/constraints in place, so autogenerated migrations
use Alembic **batch mode** (table rebuilds), enabled in `alembic/env.py`.
Always verify a new migration by running `alembic upgrade head` against a
throwaway SQLite file before shipping it.

### Upgrading to 1.0

1.0 turns three silent misconfigurations into hard failures. Check these before
rolling out:

- **`SESSION_SECRET_KEY` must be at least 32 characters.** Otherwise the app and
  the migration init container refuse to start. A key from
  `openssl rand -hex 32` (64 characters) is fine. Changing it signs everyone out.
- **Cookie-authenticated writes need an `X-Requested-With` header** (any value);
  without it they get `403` (CSRF protection). The web app sends it. Scripts
  using an API token (`Authorization: Bearer …`) are unaffected; scripts that
  replay a browser session cookie must add the header.
- **`DEV_AUTH_BYPASS=true` refuses to start** when `OIDC_ISSUER_URL` is set or
  `SESSION_COOKIE_SECURE` is `true` (its default), since either means a real
  deployment.

API timestamps now always carry their UTC offset (`…Z`). The web app needs no
changes; check any external client that parsed them as naive local times.

### Upgrading to 2.0

Sessions and API tokens are now recorded in the database so each can be revoked.
Credentials issued before the upgrade have no record and stop working:

- **Every API token must be re-issued.** Integrations get `401` until they have a
  new one (see [API tokens](#api-tokens-headless-access)).
- **Everyone signs in once more.**
- **`POST /auth/api-token` needs a JSON body with a `name`** and a browser session.
  API tokens can no longer mint further tokens.
- **Session cookies are no longer accepted as `Authorization: Bearer`** tokens;
  use an API token.

Browsers now stay signed in for 30 days since last use (previously 7 days since
login), up to 180 days after login. Change it with the chart value
`backend.sessionMaxAgeSeconds`; a `SESSION_MAX_AGE_SECONDS` already in the backend
Secret keeps applying while that value is empty. The app refuses to start when it
is above 180 days.

## Monitoring & health

| Endpoint | Meaning |
| --- | --- |
| `GET /healthz` | Liveness — the process is up |
| `GET /readyz` | Readiness — the database answers a trivial query |

Both are used as Kubernetes probes. Logs go to stdout at `LOG_LEVEL`; the auth
and reminder paths log meaningful events (user provisioning, OIDC failures,
notifications sent).

## User management

- **Provisioning is automatic.** A user record is created on first successful
  login, keyed by the OIDC `sub` claim. Email and display name are refreshed
  from the IdP on each login.
- **No roles or admin UI.** There is no concept of admin vs. normal user, and no
  per-user data isolation — **every authenticated user can see and edit all
  data.** Control access by controlling who is allowed into the Zitadel
  application (e.g. via Zitadel project authorizations/roles).
- **Removing a user** — revoke their access in Zitadel, which is only consulted at
  login (a browser in use can stay signed in for up to 180 days), then end the sessions and API tokens they already have:
  ```bash
  sqlite3 /data/greenthumb.db "DELETE FROM auth_sessions WHERE user_id = (SELECT id FROM users WHERE email = 'user@example.com');"
  ```
  To also delete their
  record, remove the row from the `users` table directly (there is no API for
  it). Note that `locations`, `plants`, `care_logs` and `reminders` reference
  `users.id` via foreign keys, so historical rows they created will block a
  delete unless reassigned/removed first.

## Security notes

- **Lost device or leaked API token:** its owner revokes that one entry under
  **Profile → Signed-in devices** or **Profile → API tokens**. For a lost device,
  also end its session in Zitadel: while that is active, the browser can sign
  straight back in. Its push notifications also keep arriving, because they belong
  to the user; delete that device's row from `push_subscriptions` to stop them.
- **Rotate `SESSION_SECRET_KEY`** if it may have leaked — doing so invalidates
  all existing sessions and API tokens (everyone re-logs in).
- **Rotate the OIDC client secret** in Zitadel if it may have been exposed, and
  update the `green-thumb-backend` secret.
- **Keep `SESSION_COOKIE_SECURE=true`** in production (the default). It's only
  safe to disable behind plain-HTTP localhost.
- **Never enable `DEV_AUTH_BYPASS`** anywhere reachable — it lets anyone obtain a
  session with no credentials.
- The app stores **no passwords**; authentication is delegated entirely to
  Zitadel.

### Dev-login bypass (local only)

When `DEV_AUTH_BYPASS=true`, `GET /auth/dev-login` provisions a demo user
(`DEV_AUTH_EMAIL` / `DEV_AUTH_DISPLAY_NAME`) and sets a valid session cookie
without contacting Zitadel — useful for local UI work and end-to-end tests.
While the flag is `false` (the default), the route returns `404`. This is
covered by tests (`tests/test_dev_login.py`) to ensure it stays inert by default.
As a second guard, the app refuses to start with `DEV_AUTH_BYPASS=true` while
`OIDC_ISSUER_URL` is set or `SESSION_COOKIE_SECURE` is `true` (its default),
since either means a real deployment.

### API tokens (headless access)

For scripts or agents that call the API without a browser, mint a long-lived
bearer token. The easy path: sign in and use **Profile → API tokens**, name
the token and choose **Generate token** (`POST /auth/api-token`), then copy it —
it's shown only once.

From a shell (no browser), mint one for an existing user instead:

```bash
uv run python scripts/mint_api_token.py user@example.com "Home Assistant"
```

Either way, send the token as `Authorization: Bearer <token>`. It has the same
access as a signed-in browser, except that it can't manage sessions or tokens, and
it doesn't need the `X-Requested-With` header that cookie-authenticated writes do
(the CSRF check; see [architecture.md](architecture.md#authentication)). Tokens
last 90 days and can be revoked one at a time on **Profile**; rotating
`SESSION_SECRET_KEY` invalidates every token and session at once. The user must already exist (log in
via Zitadel, or the dev-login bypass, once first).

## Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `/auth/login` returns `503` | `OIDC_*` not configured, or discovery URL unreachable from the backend. Check `OIDC_ISSUER_URL` and network egress. |
| Zitadel shows a redirect-URI error | The `OIDC_REDIRECT_URI` doesn't exactly match a registered redirect URI in the app. |
| Login fails, log shows `Token exchange failed` / `invalid_client` | App auth method isn't **POST**, or the client secret is wrong. |
| Login fails, log shows `ID token validation failed` | Issuer/audience/nonce mismatch — confirm `OIDC_ISSUER_URL` and that `OIDC_CLIENT_ID` is in the token audience. |
| Endless redirect to login after signing in | Session cookie not being stored. Over HTTP set `SESSION_COOKIE_SECURE=false`; ensure the browser reaches the app on the same origin as `FRONTEND_URL`. |
| Test notification returns `502` | ntfy rejected the publish — check `NTFY_URL`, `NTFY_TOKEN`, and that the topic is writable. |
| `readyz` failing | The database file/volume isn't writable or reachable; check the PVC and `fsGroup`. |
| Deploy hangs / `Multi-Attach` error on the PVC | The volume is `ReadWriteOnce`; ensure the old pod is gone (the `Recreate` strategy handles this — don't switch to `RollingUpdate`). |
