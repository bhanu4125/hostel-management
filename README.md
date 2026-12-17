# Hostel Management System

A production-grade, modular full-stack hostel management system covering the
complete resident lifecycle: inventory and bed allocation with waitlists and
room swaps, gate passes with signed-QR verification and curfew alerts, mess
menus with opt-out rebates and headcount forecasting, maintenance complaints
with priority SLAs, fee invoicing and payments with late fines, visitor logs,
night roll-call, targeted notices, executive analytics and a full audit trail.

Built as a pnpm monorepo: an Express/TypeScript API, a Next.js web app in a
warm editorial design language, and a shared RBAC/types package. Every backend
feature follows the same modular layout (routes → controller → service →
repository → validator → types, with co-located tests), and the web UI mirrors
the shared permission matrix so each role only sees what it may call.

## Architecture

```mermaid
flowchart LR
    subgraph Web["apps/web — Next.js 15 (App Router)"]
        UI["Role-aware pages<br/>TanStack Query + RHF"]
    end
    subgraph API["apps/api — Express 4 + TypeScript (strict)"]
        MW["Helmet · strict CORS · request-id<br/>rate limit · audit interceptor"]
        MOD["Feature modules<br/>routes → controller → service<br/>→ repository (Prisma / in-memory)"]
        CACHE["CacheService<br/>Redis (or memory fallback)"]
    end
    subgraph Data["Infrastructure"]
        PG[("PostgreSQL<br/>Prisma ORM")]
        RD[("Redis<br/>cache + rate limits")]
    end
    subgraph Shared["packages/shared"]
        RBAC["Roles & permission matrix<br/>API envelope · base Zod schemas"]
    end

    UI -- "Bearer JWT (refresh rotation)" --> MW --> MOD
    MOD --> PG
    MOD --> CACHE --> RD
    MOD -.-> RBAC
    UI -.-> RBAC
```

Key design decisions (see [ARCHITECTURE.md](ARCHITECTURE.md) for the full
record):

- **Repository ports everywhere.** Services depend on interfaces; Prisma
  adapters serve production, in-memory adapters (sharing the same maps
  across modules) make the entire API testable without a database.
- **Money is integer minor units** (paise) in the API; the legacy Decimal
  columns mirror totals at the Prisma boundary.
- **Derived statuses, not stored guesses:** invoice OVERDUE, complaint SLA
  breaches, occupancy and headcount are computed pure functions over
  snapshots, so numbers never drift from their source rows.
- **Append-only audit trail:** every mutation is recorded with actor, diff
  and IP; entries are sanitized (credentials redacted) and immutable.

## Stack

| Layer   | Technology                                                                                          |
| ------- | --------------------------------------------------------------------------------------------------- |
| API     | Node.js 22, Express 4, TypeScript (strict), Prisma ORM, PostgreSQL, Redis, Zod, Helmet + CORS       |
| Web     | Next.js 15 (App Router), TypeScript (strict), Tailwind CSS v4, TanStack Query, React Hook Form      |
| Shared  | `@hms/shared` — roles, permission matrix, API envelope types, base schemas                          |
| Tooling | pnpm workspaces, ESLint 9 (flat), Prettier, Vitest + Supertest / Testing Library, GitHub Actions CI |

## Repository layout

```
apps/
  api/                 Express API — src/modules/<feature>/ per feature
  web/                 Next.js app — src/app, src/components/<feature>
packages/
  shared/              @hms/shared (RBAC, envelope, base schemas)
.github/workflows/     CI: lint + typecheck + vitest on PRs and main
AGENTS.md              Operating rules (architecture, UI direction, PR workflow)
ARCHITECTURE.md        System design and decision record
DEPLOYMENT.md          Runbook: env vars, Docker Compose, production checklist
PROMPTS.md             Prompt/decision log across all phases
```

## Setup guide

### Prerequisites

- Node.js ≥ 22 and pnpm ≥ 10 (`corepack enable`)
- PostgreSQL (API database) — Redis is optional (memory fallback when unset)
- GitHub CLI (`gh`) for the PR workflow

### 1. Install and configure

```bash
pnpm install
cp .env.example .env        # root app env (web + shared defaults)
cp apps/api/.env.example apps/api/.env   # API env: DATABASE_URL, JWT_SECRET, WEB_ORIGIN, …
```

Key variables: `DATABASE_URL`, `REDIS_URL` (optional), `JWT_SECRET`
(required in production), `JWT_ACCESS_EXPIRES_IN`,
`JWT_REFRESH_EXPIRES_IN_DAYS`, `WEB_ORIGIN` (comma-separated CORS allow-list,
defaults to `http://localhost:3000`), `NEXT_PUBLIC_API_URL` (web → API base).

### 2. Database

```bash
pnpm --filter @hms/api run db:generate   # Prisma client
pnpm --filter @hms/api run db:migrate    # apply prisma/migrations
pnpm --filter @hms/api run db:seed       # roles, staff, students, inventory, menus
```

### 3. Run

```bash
# Terminal 1 — API on http://localhost:4000
pnpm --filter @hms/api run dev
curl http://localhost:4000/health

# Terminal 2 — Web on http://localhost:3000
pnpm --filter @hms/web run dev
```

### Scripts

| Command                           | What it does                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `pnpm lint`                       | ESLint over the whole repo                                      |
| `pnpm typecheck`                  | `tsc --noEmit` in every workspace package                       |
| `pnpm test`                       | Vitest in every package (444 tests)                             |
| `pnpm test:coverage`              | Vitest with v8 coverage (api ~80%, web ~94%, shared ~99% lines) |
| `pnpm format`                     | Prettier write                                                  |
| `pnpm --filter @hms/api run db:*` | Prisma generate / validate / migrate / seed / studio            |

## Seed credentials (development only)

`pnpm db:seed` creates every account with the same documented password
**`SeedPass1!`** (the seed script refuses to run in production without an
explicit opt-in). Sign in at `http://localhost:3000/login` or via
`POST /api/v1/auth/login`.

| Role          | Email(s)                                         |
| ------------- | ------------------------------------------------ |
| Administrator | `admin@seed.local`                               |
| Warden        | `warden.a@seed.local`, `warden.b@`, `warden.c@`  |
| Caretaker     | `caretaker1@seed.local`, `caretaker2@seed.local` |
| Mess Manager  | `mess@seed.local`                                |
| Accountant    | `accounts@seed.local`                            |
| Student       | `student01@seed.local` … (seeded cohort)         |

## API overview

Base path `/api/v1`. Every response uses the envelope
`{ success, data, meta? }` / `{ success: false, error: { code, message, details? } }`.
Access tokens are HS256 JWTs (15 min) with rotating refresh tokens;
`authenticate` reloads the user so deactivations apply immediately.
All routes are permission-guarded from the shared matrix in `@hms/shared`.

| Area        | Base path                                                            | Highlights                                                                                           |
| ----------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Auth/Users  | `/auth`, `/users`                                                    | Register/login/refresh/logout, admin provisioning, role + activation lifecycle                       |
| Inventory   | `/blocks`, `/floors`, `/rooms`, `/beds`                              | Capacity aggregation, Single/Double/Triple + AC types, bed asset tags, maintenance lock              |
| Allocations | `/allocations`                                                       | Assign/vacate/transfer with double-booking prevention + audit hooks                                  |
| Waitlist    | `/waitlist`                                                          | FIFO queue by room category, auto-promotion on vacate                                                |
| Room swaps  | `/room-swaps`                                                        | Mutual (submit→accept→approve) and vacant swaps, atomic bed exchange                                 |
| Occupancy   | `/occupancy`                                                         | Summary + block/floor heatmap (Redis-cached 60s)                                                     |
| Gate passes | `/gate-passes`                                                       | Types (day/overnight/home), warden approval, signed QR check-out/in, curfew alerts endpoint          |
| Mess        | `/mess-menus`, `/meal-opt-outs`, `/mess-headcount`, `/mess-feedback` | Weekly/special menus, cutoff + rebate math, headcount forecast, ratings + aggregation                |
| Complaints  | `/complaints`                                                        | Categorized tickets, priority SLA deadlines (4h/12h/24h/72h), breach escalation, technician workflow |
| Fees        | `/fee-invoices`                                                      | Semester invoices with automatic rebate deduction, payments, ₹50/day late fine (20% cap), receipts   |
| Visitors    | `/visitors`                                                          | Pre-registration, masked ID proof at check-in, host search                                           |
| Roll-call   | `/night-rollcall`                                                    | Floor batches (Present/On Leave/Absent) + absentee summary                                           |
| Notices     | `/notices`                                                           | All/Block/Floor targeting, pin-to-top, expiry                                                        |
| Analytics   | `/executive-analytics`                                               | Occupancy %, fee collection vs dues, SLA resolution avg, mess trends (Redis-cached 120s)             |
| Audit       | `/audit-logs`                                                        | Paginated trail filterable by actor/entity/entityId/action/date range                                |

## Roles at a glance

`STUDENT` (own passes, tickets, ledger, ratings) · `WARDEN` (approvals,
assignments, roll-call, notices, analytics) · `CARETAKER` (security gate
verification, technician queue, visitor check-in/out, roll-call) ·
`MESS_MANAGER` (menus, headcounts, feedback) · `ACCOUNTANT` (invoices +
payments) · `ADMIN` (everything, by construction).

## Development workflow

Every change follows the atomic PR workflow in [AGENTS.md](AGENTS.md):
focused branch → 1–3 conventional commits → lint/typecheck/tests locally →
`gh pr create` → CI green → merge to `main` → pull → next PR. CI
(`.github/workflows/ci.yml`) runs lint, typecheck and the full Vitest suite
on every PR and push to `main`.

## Delivery history

Phases 1–4 landed as 63 sequential PRs: foundations & auth (#1–#17),
inventory/allocations/waitlist/swaps/occupancy (#18–#27), gate passes & QR
(#28–#35), mess & dining (#36–#42), maintenance SLA (#43–#48), fees/visitors/
roll-call/notices (#49–#56), and finalization — executive analytics, audit
viewer, hardening, coverage and docs (#57–#63). The finalization batches
A–H (#64–#102) added cookie-session auth hardening + TOTP MFA, notifications
with SSE and an email outbox, file storage/avatars/attachments/gallery, CSV
export/import and privacy erasure, soft-delete restore, batch-query perf
work, metrics, Docker Compose deployment, the OpenAPI spec + in-app API
reference, dark mode, the PWA shell, i18n, and a command palette — released
as **v1.0.0** (2026-12-17). See [PROMPTS.md](PROMPTS.md) for the per-phase
decision log and [DEPLOYMENT.md](DEPLOYMENT.md) to run the stack.
