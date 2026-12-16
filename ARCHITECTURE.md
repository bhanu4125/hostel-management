# Architecture

This document records the system design and the decisions made across
Phases 1–4. Prompt/decision history lives in [PROMPTS.md](PROMPTS.md),
operating rules in [AGENTS.md](AGENTS.md).

## Shape: modular monolith in a pnpm monorepo

```
apps/api      Express + TypeScript        src/modules/<feature>/…
apps/web      Next.js App Router          src/app, src/components/ui
packages/
  shared      @hms/shared                 RBAC, envelopes, Zod schemas
```

A modular monolith keeps hostel operations (one deployment, one database)
simple while preserving hard module boundaries inside `apps/api`. Every
backend feature is split into single-responsibility files
(`<feature>.routes/.controller/.service/.repository/.validator/.types`
plus co-located `<feature>.service.test.ts`), so a feature can be reviewed,
tested and later extracted without touching unrelated code.

## Cross-cutting API decisions

### One response envelope

All endpoints return `{ success, data, meta? }` or
`{ success: false, error: { code, message, details? } }` (typed and
Zod-validated in `@hms/shared`). The web client can therefore unwrap data
and surface errors uniformly, and tests assert structure instead of ad-hoc
bodies. Money is always `Decimal(12,2)`; errors carry a stable
machine-readable `code` (e.g. `VALIDATION_ERROR`, `CONFLICT`) plus an
HTTP status from the `AppError` hierarchy in `apps/api/src/common/errors.ts`.

### Middleware order

`express.json()` → request logger (correlation id `x-request-id`, one JSON
line per response, health checks skipped) → routes (`validate` Zod
middleware + `asyncHandler`) → 404 handler → error handler. The error
handler renders `AppError`s with their status/code, stray `ZodError`s as
422 with field issues, and everything else as a generic 500 — internal
messages and stacks are logged, never leaked.

### Validation at the edge

Validators live with their feature and reuse base schemas from
`@hms/shared` (email normalization, password policy, pagination coercion,
UUID params). Parsed/coerced values replace raw input, so services only
see typed data.

## RBAC: one matrix, two consumers

`@hms/shared` is the single source of truth: six roles (`STUDENT`,
`WARDEN`, `CARETAKER`, `MESS_MANAGER`, `ACCOUNTANT`, `ADMIN`) and ~45
granular `<resource>:<action>` permissions. ADMIN holds all permissions by
construction (`ALL_PERMISSIONS`). The API enforces the matrix with
`requireRole` / `requirePermission` / `requireAllPermissions` guards; the
web app will use the same constants to hide/disable actions. Role
boundaries are deliberately restrictive (e.g. only WARDEN approves gate
passes; only ACCOUNTANT records payments; students can file complaints and
gate passes but administer nothing).

## Authentication

Implemented in `apps/api/src/modules/auth` with no extra crypto
dependencies (Node `crypto` only):

- **Passwords:** scrypt (N=16384, r=8, p=1) with per-password salts,
  verified in constant time.
- **Access tokens:** HS256 JWTs (15 min default) carrying
  `sub/email/role`. `authenticate` verifies the signature **and** reloads
  the user, so deactivated/deleted accounts lose access immediately.
- **Refresh tokens:** opaque 32-byte tokens; only SHA-256 hashes are
  stored. Every use rotates the token (old row revoked and linked via
  `replacedById` to its successor, 30-day default lifetime).
- **Reuse-as-theft:** presenting an already-rotated token revokes **all**
  of the user's sessions. Presenting a merely logged-out token (revoked
  with no replacement) is a plain 401 and does not disturb other sessions
  — a distinction caught by a unit test during development.
- **No user enumeration:** unknown email and wrong password both return
  the generic `Invalid email or password`. Public registration always
  creates `STUDENT` accounts; privileged roles return 403 (staff are
  provisioned by an admin in the users phase).
- Tokens are returned in the JSON body for Phase 1 simplicity; the
  httpOnly-cookie transport is a planned hardening step before launch.

The service depends on an `AuthRepository` interface: Prisma in production,
an in-memory adapter in tests — the full auth flow is tested without a
database via Supertest.

## Data model (Prisma + PostgreSQL)

`apps/api/prisma/schema.prisma` covers the Phase 1 core: `Role`, `User`,
`RefreshToken`, `Block`, `Floor`, `Room`, `Bed`, `Allocation`, `GatePass`,
`MessMenu`, `MealOptOut`, `Complaint`, `FeeInvoice`, `Visitor`, `AuditLog`,
plus domain enums. Conventions: UUID keys, `createdAt`/`updatedAt`,
`isActive` flags instead of hard deletes for operational records, and
composite uniques where the domain is naturally unique (room numbers per
floor, one meal opt-out per student/date/meal).

Two deliberate service-level invariants (plain `@@unique` cannot express
them): at most one `ACTIVE` allocation per bed/student, and waitlist
promotion ordering. Indexes (`[bedId, status]`, `[studentId, status]`,
`[status, dueDate]`, …) are shaped for those lookups. The initial migration
was generated with `prisma migrate diff --from-empty` (no shadow database
required); day-to-day migrations use `prisma migrate dev`/`deploy`.

## Web: editorial warm design system

Next.js App Router + Tailwind CSS v4 (CSS-first `@theme` tokens). The
palette is exactly the AGENTS.md warm editorial set — `#FAF8F5`/`#F2EFE9`
surfaces, `#18181B` ink, `#52525B` muted ink, `#E4E0D8` hairlines,
`#C2410C` terracotta accent (with a deepened hover shade), `#B45309`
warning, `#15803D` success. Serif (Georgia) display type for headings,
neutral system sans for UI text; flat hairline borders instead of shadows
or gradients. Base primitives (`Button`, `Card`, `Input`, `Badge`,
`DataTable`, `Modal`) are keyboard-friendly and ship with Testing Library
tests. DataTable is client-side (sorting state); passing `render`
functions from a Server Component to it is impossible by design — feature
pages that need callbacks must be client components or use a dedicated
client wrapper (a build error in PR #7 enforced this lesson).

`react-hook-form` + Zod resolvers and TanStack Query are part of the
target web stack and arrive with the first form/query-heavy pages rather
than as unused dependencies.

## CI and workflow

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`:
pnpm 10.14 + Node 22, frozen-lockfile install, Prisma client generation
(needed for typechecking the API), then lint, typecheck and the full
Vitest suite. Work follows the AGENTS.md atomic PR workflow: one focused
branch, 1–3 conventional commits, local verification, PR, merge to `main`.

## Module map (final)

Every feature is a folder under `apps/api/src/modules/<feature>/` with the
standard seven-file layout plus pure helpers; the web app mirrors the
structure under `apps/web/src/components/<feature>/` with container pages
owning TanStack Query and presentational components owning rendering.

| Area        | API modules                                                 | Key invariants                                                                                             |
| ----------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Residency   | blocks, rooms, allocations, waitlist, room-swaps, occupancy | One ACTIVE allocation per bed/student; atomic swap/transfer composites; FIFO waitlist promotion on vacate  |
| Gate passes | gatepasses (+ policy, transitions, QR, curfew)              | Per-type windows; HMAC-signed QR tokens; expiry never blocks check-in; clock-injected services             |
| Mess        | mess-menus, meal-opt-outs, mess-headcount, mess-feedback    | Special-date overrides weekly; per-meal cutoffs; integer-paise rebates; set-algebra headcount              |
| Maintenance | complaints (+ SLA, transitions)                             | Priority deadlines (4h/12h/24h/72h) with L1–L3 escalation; guarded technician state machine                |
| Money       | fee-invoices (+ fines, payments)                            | Rebate auto-deduction from the opt-out ledger; ₹50/day fine capped at 20%; derived OVERDUE status          |
| Operations  | visitors, night-rollcall, notices                           | Masked ID proof (last 4 only); residents derived live from allocations; targeted feeds resolved per viewer |
| Platform    | auth, users, audit, executive-analytics, health             | Refresh rotation with reuse-as-theft; append-only sanitized audit trail; cached executive aggregates       |

## Cross-cutting patterns that emerged

- **Derived, not stored:** complaint SLA breach, invoice OVERDUE, occupancy
  and headcount are pure evaluations over snapshots (`*.policy.ts`,
  `*.aggregate.ts`, `*.forecast.ts`, `*.summary.ts`), so stored state and
  reported state cannot drift.
- **Clock injection:** time-sensitive services accept a `now()` function —
  the integration suites drive whole lifecycles (apply → approve → late
  check-in → curfew flag) deterministically by advancing an injected clock.
- **Money in minor units:** fee/rebate arithmetic is integer paise in the
  API; Decimal columns mirror totals only at the Prisma boundary.
- **Caching:** occupancy (60s) and executive analytics (120s) sit behind
  `CacheService` (Redis in production, memory otherwise, graceful
  degradation when the store is unreachable).
- **Hardening:** Helmet response headers, strict exact-match CORS
  (`WEB_ORIGIN`), per-request correlation IDs (echoed `x-request-id`),
  auth rate limiting, and graceful shutdown (drain → force-close →
  disconnect) in `src/shutdown.ts`.

## Known limitations / planned hardening

- Refresh tokens travel in JSON bodies (httpOnly-cookie transport is the
  planned upgrade; the token store is already isolated behind an interface).
- Visitor ID proof numbers are stored masked (last 4) by design; full
  verification against the physical document stays a security-desk step.
- `schema.prisma` is a single file (~600 lines); split via
  `prismaSchemaFolder` if it outgrows comfortable review size.
- Prisma adapters are covered by typechecking and the schema, but not by
  live-database tests — the suites run against in-memory adapters by
  design, so adapter SQL is the one layer exercised only in production.
