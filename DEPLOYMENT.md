# Deployment runbook

How to run the Hostel Management System anywhere: local development, the
Docker Compose stack, and production notes (proxying, backups, rollback).

## Prerequisites

- Node.js 22 + pnpm 10 (`corepack enable`)
- PostgreSQL 16 and Redis 7 (or Docker — the compose stack provides both)
- Docker + Docker Compose v2 (for the containerized path)

## Environment variables (API)

| Variable                      | Required              | Default                                   | Notes                                                                  |
| ----------------------------- | --------------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| `NODE_ENV`                    | production            | `development`                             | `production` refuses the default JWT secret and marks cookies `Secure` |
| `DATABASE_URL`                | yes (real use)        | —                                         | `postgresql://user:pass@host:5432/hostel_management`                   |
| `REDIS_URL`                   | recommended           | in-memory fallback                        | Cache + rate limiting; the API degrades gracefully without it          |
| `JWT_SECRET`                  | **yes in production** | dev-only default (rejected in production) | ≥16 chars; use a long random secret                                    |
| `JWT_ACCESS_EXPIRES_IN`       | no                    | `15m`                                     | Access-token lifetime                                                  |
| `JWT_REFRESH_EXPIRES_IN_DAYS` | no                    | `30`                                      | Refresh-token lifetime                                                 |
| `WEB_ORIGIN`                  | recommended           | `http://localhost:3000`                   | Comma-separated browser origins allowed by CORS + CSRF (exact matches) |
| `FILE_STORAGE_DIR`            | no                    | `uploads`                                 | Local-disk root for uploaded files/avatars                             |
| `API_PORT`                    | no                    | `4000`                                    |                                                                        |

Web build-time variable (inlined into the browser bundle):

| Variable              | Notes                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | API base the browser calls, e.g. `http://localhost:4000/api/v1`. Set at **build** time; changing it later requires a rebuild. |

## Path A — Docker Compose (recommended)

```bash
git clone https://github.com/bhanu4125/hostel-management.git
cd hostel-management
# production-shaped defaults; override JWT_SECRET for anything real:
JWT_SECRET="$(openssl rand -hex 32)" docker compose up --build -d
```

This starts Postgres, Redis, the API (which applies all migrations on boot),
and the web app:

- Web: http://localhost:3000
- API: http://localhost:4000 (health at `/health`, spec at `/api/v1/openapi.json`)

Seed a fresh database (dev credentials — never in production):

```bash
# The seed is destructive (it wipes tables) and the API refuses it in
# production unless explicitly overridden — local compose only:
docker compose exec -e ALLOW_DESTRUCTIVE_SEED=true api pnpm --filter @hms/api run db:seed
# admin@seed.local / SeedPass1! (see README "Seed credentials")
```

Useful commands:

```bash
docker compose ps                 # service health
docker compose logs -f api        # API logs (JSON lines, one per request)
docker compose down               # stop (data persists in volumes)
docker compose down -v            # stop and wipe data volumes
```

## Path B — Bare metal / pnpm

```bash
pnpm install --frozen-lockfile

# 1. Infrastructure (Postgres + Redis without the app containers):
docker compose up -d postgres redis

# 2. API environment + database:
cp apps/api/.env.example apps/api/.env   # if present; otherwise export vars
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/hostel_management
export JWT_SECRET=...                     # long random value
pnpm --filter @hms/api run db:generate
pnpm --filter @hms/api run db:deploy      # apply migrations
pnpm --filter @hms/api run db:seed        # optional dev data (development only)
pnpm --filter @hms/api start              # tsx src/index.ts on :4000

# 3. Web (separate terminal):
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1 pnpm --filter @hms/web build
pnpm --filter @hms/web start              # production server on :3000
```

For day-to-day development use `pnpm dev` per package (`tsx watch` API,
`next dev` web) instead of the production commands.

## Production checklist

1. **Secrets** — set a real `JWT_SECRET` (the API refuses to boot in
   `production` with the dev default) and strong Postgres credentials.
2. **HTTPS everywhere** — refresh/CSRF cookies are `Secure` in production;
   terminate TLS at your reverse proxy (nginx/Caddy/ALB) and forward to the
   web (3000) and API (4000) containers. Example nginx sketch:

   ```nginx
   server {
     listen 443 ssl;
     server_name hostel.example.com;
     location /api/ { proxy_pass http://127.0.0.1:4000; }
     location /metrics { proxy_pass http://127.0.0.1:4000; }
     location /        { proxy_pass http://127.0.0.1:3000; }
   }
   ```

3. **Origins** — set `WEB_ORIGIN=https://hostel.example.com` so CORS and the
   CSRF origin check trust exactly your public origin.
4. **Do not seed** production databases with dev accounts; provision the
   first admin via `POST /users` with an admin token or directly in SQL,
   then rotate its password and enroll TOTP MFA.
5. **Backups** — nightly `pg_dump` of the `hostel_management` database plus
   a snapshot of the uploads storage (`FILE_STORAGE_DIR` / the API
   container's `uploads` directory). Redis holds only cache/rate-limit
   state and needs no backup.
6. **Smoke after deploy** — `curl /health`, sign in as admin, and open
   `/dashboard/api-docs`; `GET /metrics` (admin token) shows request
   totals and error counts per route.

## Migrations

- Migrations live in `apps/api/prisma/migrations/` and are append-only.
- Compose/CI apply them with `prisma migrate deploy`. Never edit an applied
  migration; add a new one (`db:migrate` in dev, reviewed SQL in the PR).
- CI proves the whole chain applies on a fresh Postgres 16 for every PR.

## Rollback

1. Stop the new version (`docker compose down` or your process manager).
2. `git checkout <previous-tag-or-commit>` and rebuild/redeploy.
3. If the release included migrations, the schema may be ahead of the old
   code. Prefer forward-fixing; only roll schema back with
   `prisma migrate resolve` after a reviewed plan — never hand-edit
   `_prisma_migrations`.

## Troubleshooting

| Symptom                                           | Likely cause / fix                                                                                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API exits immediately in production               | `JWT_SECRET` unset/default — the boot guard rejects it. Set a ≥16-char secret.                                                                           |
| Browser login fails with a CORS/credentials error | `WEB_ORIGIN` doesn't include the exact web origin, or the web build's `NEXT_PUBLIC_API_URL` points elsewhere. Fix env and **rebuild** the web image.     |
| 403 on mutations from the browser                 | CSRF: the origin isn't allow-listed or the `x-csrf-token` header is missing (only the web client adds it — API clients without `Origin` are unaffected). |
| Uploads disappear after redeploy                  | `FILE_STORAGE_DIR` points inside the container's writable layer — mount a volume there (compose uses `apps/api/uploads`; back it up).                    |
| Stale occupancy/analytics numbers                 | Cache TTLs are 60s/120s; allocation mutations invalidate immediately. `?refresh=true` on the read endpoints forces a reload.                             |
| `/metrics` 403                                    | Metrics are admin-only by design; sign in with an `ADMIN` token.                                                                                         |
| Slow graceful shutdown                            | The API drains in-flight requests on SIGTERM; check `docker compose ps` health after `down`.                                                             |

## CI guarantees

Every PR runs: frozen install → Prisma generate → **migrations applied to a
real Postgres** → lint → typecheck → tests **with coverage gates**
(api ≥75%, web ≥88%, shared ≥95% lines) → web production build. A separate
Playwright job boots the full seeded stack and runs the login smoke + axe
accessibility audits.
