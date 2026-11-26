# FMS

A pnpm workspace with a React UI, Express API, and PostgreSQL database. The API uses `pg-promise` so SQL stays visible and explicit.

The application includes database-backed batch, product/formulation, material request, inventory, SOP, Quality/CAPA, equipment maintenance, user administration, audit, and account settings workflows. Dashboard counts, batches, alerts, review queue, and audit activity come from PostgreSQL. Analytics charts and fallback records are explicitly labeled as sample data. See [FMS scope and controls](docs/fms-scope-and-controls.md) for workflow coverage and known limitations.

This repository is an operational prototype; it is not a validated GMP computerized system or a validated electronic-signature / electronic-batch-record system. Complete site-specific validation, procedures, access governance, and record controls before regulated use.

## Requirements

- Node.js 20+
- pnpm 10+
- Docker Desktop (for PostgreSQL)

## Run locally

```bash
pnpm install
docker compose up -d
cp .env.example .env
cp apps/api/.env.example apps/api/.env
pnpm migrate:up
pnpm user:seed
pnpm dev
```

Open `http://localhost:5173` for the UI. The API runs at `http://localhost:3001`.

### Deploying the UI

The UI build reads `VITE_API_URL` from the workspace `.env` when it is built. For IIS hosting the UI and API on the same machine, leave this value empty. The UI includes a `web.config` that routes `/api` requests to `http://localhost:3001`; the IIS URL Rewrite and Application Request Routing (ARR) modules must be installed, ARR proxying enabled, and the API must be running on port 3001. Rebuild and redeploy the UI after changing the value. For a separately hosted API, set `VITE_API_URL` to its browser-reachable origin (for example, `https://api.example.com`) before building. Never use `localhost` for an API accessed from another computer, because the browser interprets it as the user's own computer.

## Migrations

Migration files live in `apps/api/migrations` and contain `-- up` and `-- down` sections.

```bash
pnpm migrate:status
pnpm migrate:up
pnpm migrate:down
```

`migrate:down` rolls back the most recently applied migration. Each migration runs in a database transaction.

To provision the initial system administrator, set `SAMPLE_USER_NAME`, `SAMPLE_USER_EMAIL`, and a private `SAMPLE_USER_PASSWORD` (at least 12 characters) in `apps/api/.env`, then run:

```bash
pnpm user:seed
```

The seed command assigns the System Administrator role. For an existing account with `SAMPLE_USER_EMAIL`, a missing or short sample password preserves its current password while promoting the account. Creating a new administrator or changing the password requires a configured password of at least 12 characters.

## Authentication

The API uses email/password authentication with `bcryptjs` password hashes and seven-day JWTs in an `HttpOnly` cookie named `fms_auth`. Run `pnpm migrate:up` to add the `users.password_hash` column. Set a long random `JWT_SECRET` in `.env` before using login outside local development.

Users and roles are managed from the **Users & Roles** module, available only to a system administrator. New sign-ups have no role and remain pending until an administrator assigns one. Role permissions are checked by the API for each protected module request. Apply migrations and provision the first administrator before using the new access controls:

```bash
pnpm migrate:up
pnpm user:seed
```

- `POST /api/users/login` with `{ "email": "...", "password": "..." }`
- `GET /api/users/me` to restore the current session
- `POST /api/users/logout` to clear the authentication cookie

## Structure

- `apps/api`: Express API, raw SQL access, and migration runner
- `apps/ui`: Vite + React client
- `docs/database-design.md`: database entities, relationships, and workflow decisions
- `docker-compose.yml`: local PostgreSQL
# fms
