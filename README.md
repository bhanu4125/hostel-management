# Hostel Management System

A production-grade, modular full-stack hostel management system: residency
(blocks, floors, rooms, beds, allocations), leave (gate passes), mess
(menus, meal opt-outs and rebates), complaints, fee invoicing, visitors and
audit logging — with role-based access for students, wardens, caretakers,
mess managers, accountants and admins.

> Phase 1 (Batch 1) is complete: monorepo scaffold, CI, shared RBAC/types,
> API core, Prisma schema, auth module, and the web editorial design system.
> See [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions and
> [PROMPTS.md](PROMPTS.md) for the decision/prompt log.

## Stack

| Layer   | Technology                                                                       |
| ------- | -------------------------------------------------------------------------------- |
| API     | Node.js 22, Express 4, TypeScript (strict), Prisma ORM, PostgreSQL, Zod          |
| Web     | Next.js 15 (App Router), TypeScript (strict), Tailwind CSS v4                    |
| Shared  | `@hms/shared` — roles, permission matrix, API envelope types, Zod schemas        |
| Tooling | pnpm workspaces, ESLint 9 (flat), Prettier, Vitest + Supertest / Testing Library |

Redis is part of the target stack (added with the caching/queue phases);
the current auth implementation needs no external services beyond Postgres.

## Repository layout

```
apps/
  api/                 Express API — src/modules/<feature>/ per feature
  web/                 Next.js app — src/app, src/components/ui
packages/
  shared/              @hms/shared (RBAC, envelope, base schemas)
.github/workflows/     CI: lint + typecheck + vitest on PRs and main
AGENTS.md              Operating rules (architecture, UI direction, PR workflow)
ARCHITECTURE.md        System design and Phase 1 decisions
PROMPTS.md             Prompt/decision log
```

## Prerequisites

- Node.js ≥ 22 and pnpm ≥ 10 (`corepack enable` or `npm i -g pnpm`)
- PostgreSQL (for running the API against a real database)
- GitHub CLI (`gh`) for the PR workflow

## Quickstart

```bash
pnpm install
cp .env.example .env   # adjust values; never commit real secrets

# Database (apps/api/.env.example has the API-specific variables)
pnpm --filter @hms/api run db:generate
pnpm --filter @hms/api run db:migrate   # applies prisma/migrations
pnpm --filter @hms/api run db:seed      # creates the six RBAC roles

# Terminal 1 — API on http://localhost:4000
pnpm --filter @hms/api run dev
curl http://localhost:4000/health

# Terminal 2 — Web on http://localhost:3000
pnpm --filter @hms/web run dev
```

## Scripts

| Command                           | What it does                                          |
| --------------------------------- | ----------------------------------------------------- |
| `pnpm lint`                       | ESLint over the whole repo                            |
| `pnpm typecheck`                  | `tsc --noEmit` in every workspace package             |
| `pnpm test`                       | Vitest in every package (65 tests at Phase 1 Batch 1) |
| `pnpm format`                     | Prettier write                                        |
| `pnpm --filter @hms/api run db:*` | Prisma generate / validate / migrate / seed / studio  |

## API conventions

- **Envelope:** every response is `{ success: true, data, meta? }` or
  `{ success: false, error: { code, message, details? } }` — see
  `packages/shared/src/api-envelope.ts`.
- **Health:** `GET /health` and `GET /api/v1/health`.
- **Auth (mounted at `/api/v1/auth`):**

  | Endpoint         | Auth          | Purpose                                             |
  | ---------------- | ------------- | --------------------------------------------------- |
  | `POST /register` | public        | Creates a STUDENT account (staff provisioned later) |
  | `POST /login`    | public        | Email + password → access/refresh tokens            |
  | `POST /refresh`  | refresh token | Rotates the refresh token, issues a new pair        |
  | `POST /logout`   | Bearer        | Revokes the presented refresh token (or all)        |
  | `GET /me`        | Bearer        | Current user profile                                |

- **RBAC:** guards (`requireRole`, `requirePermission`) enforce the shared
  matrix in `@hms/shared`; ADMIN holds every permission by construction.

## Development workflow

Every change follows the atomic PR workflow in [AGENTS.md](AGENTS.md):
focused branch → 1–3 conventional commits → lint/typecheck/tests →
`gh pr create` → merge to `main` → pull → next PR. CI
(`.github/workflows/ci.yml`) runs lint, typecheck and tests on every PR
and push to `main`.

### Phase 1 — Batch 1 PRs

| PR  | Branch                          | Title                                             | Status  |
| --- | ------------------------------- | ------------------------------------------------- | ------- |
| #1  | `chore/monorepo-scaffold`       | pnpm workspace, TS/ESLint/Prettier, env examples  | merged  |
| #2  | `ci/github-actions`             | GitHub Actions lint/typecheck/vitest pipeline     | merged  |
| #3  | `feat/shared-rbac-types`        | 6 roles, permission matrix, envelope, Zod schemas | merged  |
| #4  | `feat/api-core-bootstrap`       | Express core: logger, validation, errors, health  | merged  |
| #5  | `feat/prisma-schema-core`       | Core Prisma schema + initial migration            | merged  |
| #6  | `feat/api-auth-rbac`            | Auth module: rotation, logout, RBAC guards        | merged  |
| #7  | `feat/web-editorial-theme`      | Next.js editorial theme + UI primitives           | merged  |
| #8  | `docs/architecture-and-prompts` | README, ARCHITECTURE, PROMPTS                     | this PR |
