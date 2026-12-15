# Green Thumb

[![Copier](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/copier-org/copier/master/img/badge/badge-grayscale-inverted-border-orange.json)](https://github.com/copier-org/copier)
[![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=fff)](#)
[![uv](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/astral-sh/uv/main/assets/badge/v0.json)](https://github.com/astral-sh/uv)
[![Ruff](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/charliermarsh/ruff/main/assets/badge/v0.json)](https://github.com/charliermarsh/ruff)
[![Checked with ty](https://img.shields.io/badge/types-ty-261230.svg)](https://github.com/astral-sh/ty)
[![pre-commit](https://img.shields.io/badge/pre--commit-enabled-brightgreen?logo=pre-commit&logoColor=white)](https://github.com/pre-commit/pre-commit)

A self-hosted plant care tracker for your homelab: log watering, fertilising
and repotting, get push reminders (via [ntfy](https://ntfy.sh)) when care is
due, and keep photos of your plants — all stored in a single SQLite database,
with SSO login through [Zitadel](https://zitadel.com).

## Features

- **Plants** with species, scientific name, location, tags, notes, and photos
- **Species library** — shared care profiles (light/water/soil advice,
  deadheading, toxicity, common illnesses) with default care plans that seed
  each plant's reminders
- **Locations** (rooms / areas) with plant counts
- **Care logging** — watering, fertilising, repotting, or custom events (backdatable)
- **Reminders** — get notified when a plant hasn't had a care event within N days
- **Seasonal care** — per-species season plans slow watering and pause feeding
  while plants are resting, then pick the pace back up in spring; jobs like
  repotting can be pinned to a window of months instead
- **Today** — which plants need care right now, overdue and upcoming care, with one-tap logging and Undo
- **Calendar** — monthly view of upcoming care
- **Photos & history** — gallery per plant with a selectable cover photo,
  plus a merged photo/care timeline
- **Light and dark** themes that follow the device setting
- **Installable PWA** with native **Web Push** notifications and/or ntfy
  (per-user topic override)
- **SSO login** through Zitadel (OIDC); no passwords stored by the app

> **Single shared household instance.** Every signed-in user sees and can edit
> **all** plants, locations, logs and reminders — there is no per-user data
> separation. Access is controlled entirely by who you allow into the Zitadel
> application. See [administration.md](docs/administration.md#user-management).

## Tech stack

- **Backend:** FastAPI + SQLModel (async, aiosqlite), Alembic migrations, Python 3.14 — `src/greenthumb/`
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS 4 + TanStack Query 5 — `frontend/`
- **Database:** SQLite (single file)
- **Deployment:** Helm chart (`charts/green-thumb/`, published as an OCI artifact) synced by ArgoCD; locally, uv + the Vite dev server
- **Interactive API docs:** Swagger UI at `/docs` on a running backend

## Quick start (local development)

```bash
uv sync --group dev
cp .env.example .env               # set SESSION_SECRET_KEY; add OIDC values for real login
uv run alembic upgrade head
uv run uvicorn greenthumb.main:app --reload    # API on :8000, docs at /docs

cd frontend && npm ci && npm run dev           # SPA on http://localhost:5173
```

No Zitadel at hand? Leave `OIDC_ISSUER_URL` empty, start the backend with
`DEV_AUTH_BYPASS=true`, and open `http://localhost:5173/auth/dev-login`. See
[docs/setup.md](docs/setup.md#local-development).

## Documentation

Full documentation lives in [docs/](docs/):

| Document | For whom | Contents |
| --- | --- | --- |
| [user-guide.md](docs/user-guide.md) | Everyday users | Signing in, managing plants/locations, logging care, reminders, calendar, notifications |
| [setup.md](docs/setup.md) | Operators deploying it | Local development, Kubernetes/ArgoCD, building images |
| [administration.md](docs/administration.md) | Operators running it | Configuration reference, Zitadel/ntfy setup, backups, migrations, monitoring, security, troubleshooting |
| [architecture.md](docs/architecture.md) | Developers & curious operators | Tech stack, auth flow, reminder engine, data model, API reference |
| [development.md](docs/development.md) | Contributors | Running locally, tests, e2e, regenerating API types, conventions |

The original product specification lives in [SPEC.md](SPEC.md).
