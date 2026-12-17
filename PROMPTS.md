# PROMPTS.md — decision & prompt log

Major architectural decisions and prompt iterations, per AGENTS.md rule 6.
Newest entries first within each phase.

## Phase 4 finalization batches A–H (PRs #64–102)

### Prompt

> Build according to the Batch A–H plan (40 PRs, #64–103): auth hardening,
> notifications, files/media, data portability, performance, observability
> & CI, deployment/docs, and a final polish wave — each as its own
> sequential atomic PR with local verification.

### Execution notes & decisions

- **Batch A (auth, #64–68):** refresh tokens moved to the `hms_refresh`
  httpOnly cookie with double-submit CSRF; TOTP MFA implemented with
  `node:crypto` only (RFC 6238) — login returns a short-lived signed
  challenge instead of tokens until the second factor verifies.
- **Batch B (notifications, #69–73):** one `notify()` entry point emits to
  a persisted inbox, an in-process emitter (SSE stream), and the email
  outbox; complaint transitions call it best-effort so notifications can
  never fail the originating operation.
- **Batch C (files, #74–77):** a `FileStorage` port (in-memory + local
  disk) separates binaries from metadata; one generic `entityType`/
  `entityId` link powers avatars, complaint attachments and the gallery;
  gallery uploads are curator-restricted in the service, not the route.
- **Batch D (data, #78–81):** CSV export/import share one parser/builder
  with formula-injection guards; erasure anonymizes in place to keep
  relational history intact; complaint deletion became soft-delete with
  trash/restore rather than row destruction.
- **Batch E (perf, #82–85):** Prisma adapter contract tests pin query
  shapes without a live DB in unit CI; per-row capacity queries replaced
  with grouped batch queries; allocation mutations invalidate occupancy
  and analytics caches via the existing allocation-hooks seam.
- **Batch F (observability/CI, #86–89):** in-process metrics (no new
  deps); CI gained coverage gates set just below measured baselines,
  a real Postgres migration-apply check, a bundle budget, and a
  Playwright + axe job against the seeded stack — which immediately
  found (and we fixed) a missing CORS `credentials: true`.
- **Batch G (docs/deploy, #90–93):** hand-authored OpenAPI 3.1 served at
  `/api/v1/openapi.json` and rendered in-app so docs cannot drift from
  the served contract; Compose stack verified locally end-to-end.
- **Batch H (polish, #94–103):** controller coverage driven by the
  per-file coverage summary (executive 0%→100%, blocks 41%→100%);
  dark mode via CSS-variable palette overrides (zero per-component
  `dark:` classes); PWA shell with network-only API traffic; i18n as a
  typed catalog with English fallback; bundle budget measured from the
  Next build manifest and enforced in CI.

### Verification at end of Batch H

- PRs #64–#102 merged sequentially, each green on lint/typecheck/vitest
  (plus `next build` on web PRs and the Playwright job throughout).
- Suite at PR #100: 564 tests (api 362, web 185, shared 17); coverage
  gates api ≥75%, web ≥88%, shared ≥95% lines.
- **Final verification (PR #103):** full local pass — lint, typecheck,
  `test:coverage` (api 83.1%, web 93.9%, shared 99.5% lines), web build +
  bundle budget, and a live Docker Compose smoke (fresh Postgres →
  migrations on boot → seed behind the production guard → real admin
  login). The smoke caught one runbook inaccuracy (compose seed needs
  `ALLOW_DESTRUCTIVE_SEED=true`), fixed in the same PR.
- **Release:** v1.0.0 tagged on the PR #102 merge commit. Totals at
  release: 102 merged PRs, 225 commits, ~43.4k source+test lines
  (28.4k source / 15.1k test across api, web, shared).

## Phase 4 — Finalization (2026-12-16)

### Prompt

> Execute Phase 4 as separate sequential PRs: (1) executive analytics
> endpoints with Redis caching, (2) paginated/filterable audit viewer,
> (3) executive dashboard web, (4) audit trail web UI with diff drawer,
> (5) perf hardening (Helmet, strict CORS, request IDs, indexes, graceful
> shutdown), (6) coverage audit + edge-case tests, (7) docs final polish.

### Execution notes & decisions

- **Analytics reuse, don't reinvent:** occupancy totals come from the
  existing heatmap aggregation, complaint breaches from the SLA evaluator,
  and mess trends from the headcount forecast — the executive module is a
  snapshot composer plus pure aggregators, cached 120s per window.
- **Audit viewer was an extension, not a rebuild:** the Phase 1 audit
  module already paginated by actor/entity/action; Phase 4 added the
  date-range + entityId filters and a single-entry fetch the UI needs.
- **Hardening is middleware-level:** Helmet + strict exact-match CORS
  (`WEB_ORIGIN`) inside `createApp` so tests exercise the real stack;
  request-ID tracing already existed from Phase 1 and gained coverage
  assertions. Graceful shutdown was extracted to a testable helper
  (`src/shutdown.ts`) with drain-timeout force-close.
- **Coverage:** v8 instrumentation added to all three packages
  (`test:coverage`); type-only files excluded from the metric. Baseline →
  final: api 70.8% → 79.7% lines (route tests for rooms/mess-menus/
  notices/visitors controllers, QR malformed-payload edges), web
  91.8% → 94.4% (token-store, AuthLayout, formatter edges), shared 99.4%
  (envelope schema tests). Remaining uncovered lines are overwhelmingly
  Prisma adapter bodies, which need a live database by construction.
- **Docs:** README rewritten end-to-end (Mermaid architecture diagram,
  setup guide, seed credentials, full API overview); ARCHITECTURE.md
  gained the final module map and cross-cutting patterns; this log closes
  the phase history at PR #63.

### Verification at end of Phase 4

- PRs #57–#63 merged sequentially, each green on lint/typecheck/vitest
  (plus `next build` on web PRs).
- New tests: analytics 6, audit filters 1, web executive 4, web audit 5,
  hardening 8, coverage push +19 (444 tests total: api 283, web 144,
  shared 17).

## Phase 3C — Fees, Visitors, Attendance, Notices (2026-12-16)

### Prompt

> Execute Phase 3C as separate sequential PRs: (1) semester fee invoices
> with automatic mess-rebate deduction, (2) payments with late-fine
> calculator + receipt payload, (3) security visitor log with ID proof,
> (4) floor-by-floor night roll-call + absentee summary, (5) targeted
> notice board with pinning/expiry, (6) fees ledger web, (7) visitors/
> roll-call/notices web, (8) Phase 3C integration tests.

### Execution notes & decisions

- **Money is integer minor units in the API** (paise), converted to the
  legacy Decimal columns only at the Prisma boundary. Rebates are never
  hand-entered: invoice generation sums the student's approved opt-outs
  for the rebate month via the mess policy summarizer.
- **Late fine:** ₹50/overdue calendar day capped at 20% of the invoice
  amount, assessed (never decreasing) at payment time; OVERDUE is a
  derived status applied consistently in views and list filtering.
- **Privacy:** visitor ID proof numbers are stored masked (last 4
  characters only) — the full number never persists.
- **Roll-call residents** are derived live from ACTIVE allocations →
  beds → rooms → floors, so vacated students vanish from the sheet and
  unmarked residents are reported explicitly (never assumed present).
- **Notice targeting** resolves a student's block/floor from their active
  bed allocation at read time; pinned-first ordering and expiry hiding
  are pure functions (`notices.targeting.ts`).
- Web follows the established container/presentational split; receipt is
  a printable editorial view fed by the receipt payload endpoint.

### Verification at end of Phase 3C

- PRs #49–#56 merged sequentially, each green on lint/typecheck/vitest
  (plus `next build` on web PRs).
- New tests: invoices 8, payments/fines 7, visitors 6, roll-call 5,
  notices 5, web fees 5, web visitors/rollcall/notices 10, Phase 3C
  integration 6.

## Phase 3B — Maintenance & SLA (2026-12-16)

### Prompt

> Execute Phase 3B as separate sequential PRs: (1) categorized complaint
> CRUD linked to room/block, (2) priority SLA engine (4h Urgent / 24h
> Standard / 72h Low) + breach escalation, (3) technician assignment &
> Open → Assigned → In Progress → Resolved → Closed state machine,
> (4) student web tracker with SLA badges, (5) maintenance portal +
> warden breach overview, (6) integration tests.

### Execution notes & decisions

- **One `complaints` module, layered PRs:** core CRUD (#43) → SLA policy
  (#44) → workflow transitions (#45), mirroring the gate-pass layering.
  Categories added `FURNITURE`/`HOUSEKEEPING` (Wi-Fi reuses `INTERNET`);
  `ASSIGNED` status arrived with the core migration.
- **SLA windows:** URGENT 4h, HIGH 12h, MEDIUM 24h (Standard), LOW 72h.
  Deadlines are stamped at creation, recomputed from `createdAt` on
  priority change, and evaluated pure-function style at read time —
  escalation L1 (overdue) → L2 (>half window) → L3 (>full window).
  Resolved-late tickets count as historically breached but never appear
  in active breaches.
- **Block derivation:** a room-linked ticket inherits its block from
  room → floor → block; an explicit mismatched `blockId` is a 422.
- **State machine first, actor check second is deliberate:** transition
  guards (409) and technician-actor guards (403) compose; the integration
  suite documents that resolving unassigned tickets yields 403.
- **Web mirrors API views:** SLA countdown/breach badges derive from the
  server-computed `isBreached`/`overdueMinutes` fields.

### Verification at end of Phase 3B

- PRs #43–#48 merged sequentially, each green on lint/typecheck/vitest
  (plus `next build` on web PRs).
- New tests: complaints core 7, SLA 6, workflow 6, web student 6,
  web maintenance 5, complaints integration 5.

## Phase 3A — Mess & dining (2026-12-15)

### Prompt

> Execute Phase 3A (Mess & Dining) as separate sequential PRs: (1) menu
> scheduler CRUD, (2) meal opt-out / mess-cut with cutoff + rebates,
> (3) headcount forecasting (residents − leaves − opt-outs), (4) meal
> feedback + aggregation, (5) student mess portal web, (6) mess manager
> dashboard web, (7) integration tests for cutoff, rebate math, headcount.

### Execution notes & decisions

- **Menus are entries, resolution is pure:** weekly entries (weekday +
  optional effective range) and special-date one-offs share one table
  (`specialDate` added in PR #36); resolution priority is special-date →
  latest `effectiveFrom` → latest created. Overlapping active entries for
  the same slot are rejected at write time (409), so reads never guess.
- **Cutoffs are per meal:** deadline = meal start − lead (Breakfast/Lunch/
  Dinner 12h, Snacks 8h), enforced identically on create and cancel — after
  the cutoff the kitchen count is already locked. Meal times are UTC policy
  constants (documented simplification) so tests are timezone-proof.
- **Money is integer paise everywhere** (₹40/₹60/₹25/₹60 per meal); the web
  preview mirrors the constants for instant feedback, the server always
  recomputes.
- **Headcount is set algebra, not counters:** residents (ACTIVE allocations)
  minus distinct approved-leave students covering the date minus distinct
  per-meal opt-outs, with leave∩opt-out counted once and a floor of zero.
  The snapshot port composes sibling repositories in-memory and queries
  tables directly in Prisma.
- **Feedback edits expire after 7 days**; one rating per student/date/meal.
- Permissions: added `mess-headcount:read` and `mess-feedback:*` to the
  shared matrix; menu deactivation rides on `mess-menus:update` (the matrix
  intentionally has no menu-delete grant for managers).

### Verification at end of Phase 3A

- PRs #36–#42 merged sequentially, each green on lint/typecheck/vitest
  (plus `next build` on web PRs).
- New tests: menus 8, opt-outs 10, headcount 4, feedback 5, web portal 7,
  web manager 6, mess lifecycle integration 7.

## Phase 2B — Gate passes, QR verification, curfew alerts (2026-12-15)

### Prompt

> Read AGENTS.md strictly and follow the Git & Atomic PR workflow. Execute
> Phase 2B as separate, sequential PRs merged into main: (28) GatePass core
> with type/window policy, (29) warden approval workflow, (30) signed QR +
> security check-out/check-in, (31) curfew detector + alerts endpoint,
> (32) student web (form, QR card, history), (33) warden approval queue web,
> (34) security scanner web, (35) end-to-end API integration tests. Verify
> lint, typecheck, and vitest on every PR before merging.

### Execution notes & decisions

- **One module, layered PRs:** all backend work lives in
  `modules/gatepasses/`; each PR added one layer (core → approval → QR →
  curfew) behind the same repository port, with pure helpers split out
  (`gatepasses.policy.ts` windows, `gatepasses.transitions.ts` guards,
  `gatepasses.qr.ts` signing, `gatepasses.curfew.ts` detection) so the
  service file stays focused.
- **Schema grew incrementally:** `GatePassType` + `CANCELLED` status (#28),
  `approvalRemarks` (#29), `checkedOutAt/ById`, `checkedInById` (#30).
- **Window rules are per pass type:** DAY_OUTING 1–12h same-day, OVERNIGHT
  > 6–48h later-day, HOME_LEAVE 24h–14d; exits must be future. Overlap checks
  > are half-open (`[start,end)`) so back-to-back passes never clash.
- **QR tokens are HMAC-signed, expiry is advisory:** `base64url(payload).hmac`
  binds pass/student/window-end. Tampering fails verification (422), but an
  _expired_ token still checks in — late returns must be recordable; the
  curfew detector flags them afterwards from the exact timestamps.
- **Check-out window:** from 30 minutes before `exitAt` until
  `expectedReturnAt`; check-in completes the pass as USED.
- **Clock injection:** `GatePassesService`/`CurfewService` take a `now()`
  function (default real time) so unit and integration tests control time
  deterministically — the PR #35 suite drives a full day-outing→late-return
  cycle by advancing the injected clock.
- **New permission `gatepasses:verify`** (warden + caretaker) gates the
  security endpoints and the scanner page; students are scoped to their own
  passes/alerts in the service layer.
- **Web follows the established container/presentational split:**
  `components/gatepasses/` holds form, active QR card, history, quick-remark
  modal, approval queue and scanner console; pages wire TanStack Query.

### Verification at end of Phase 2B

- PRs #28–#35 merged sequentially, each with green lint/typecheck/vitest
  (and `next build` for web PRs).
- New tests: gatepass core/policy 8, approval 4, QR/verification 6, curfew
  7, web student 8, web warden queue 6, web scanner 6, gate-pass lifecycle
  integration 8.

## Phase 2A — Rooms, allocations, waitlist, swaps, occupancy (2026-12-15)

### Prompt

> Read AGENTS.md strictly and follow the Git & Atomic PR workflow. Execute
> Phase 2A as separate, sequential PRs merged into main: (18) Blocks/Floors
> CRUD + capacity, (19) Rooms/Beds CRUD, (20) allocation core, (21) waitlist
> engine, (22) room-swap workflow, (23) occupancy stats + Redis cache,
> (24) web inventory views, (25) web occupancy heatmap, (26) web allocation/
> waitlist/swap UI, (27) Supertest integration tests. Verify lint,
> typecheck, and vitest on every PR before merging.

### Execution notes & decisions

- **Schema grew incrementally per PR**, each with its own migration:
  `RoomCategory`/`AcType`/`BedStatus` + bed `assetTag`/`maintenanceReason`
  (#19), `WaitlistEntry` (#21), `RoomSwapRequest` (#22). Seed maps legacy
  capacity to category.
- **Capacity is derived, never stored-trusted:** SINGLE/DOUBLE/TRIPLE map to
  1/2/3 beds; an explicit mismatched `capacity` is rejected (422).
- **Bed.status is kept in step with allocations atomically:** Prisma
  composites run in `$transaction` with a conditional `VACANT → OCCUPIED`
  flip as the concurrency-level double-booking guard; the in-memory adapter
  performs the same steps over the shared rooms store.
- **Waitlist promotion is a hook, not a poller:** `AllocationsService`
  accepts an `onBedVacated` hook (PR #20 seam); the waitlist engine (PR #21)
  is wired to it in `index.ts`. Eligibility (category, AC preference,
  active STUDENT, no existing bed) is a pure function
  (`waitlist.queue.ts`); ineligible entries are skipped, never blocking.
  Queue position is derived per category — the first implementation
  re-sorted equal timestamps by UUID and scrambled FIFO; caught by its own
  test, fixed to a stable time-only sort.
- **Swaps re-validate at approval:** beds captured at submission are
  re-checked in `approve`; a stale request fails 409 with allocations
  untouched (atomicity is asserted in both unit and integration tests).
- **Occupancy reads are snapshot + pure aggregation**, cached 60s via the
  existing `CacheService` (Redis in prod, memory otherwise; degrades to
  direct loads). Effective bed state trusts ACTIVE allocations over stored
  status except MAINTENANCE.
- **Permissions extended in-module:** `blocks:*`, `floors:*`, `waitlist:*`,
  `room-swaps:*`, `occupancy:read` added to the shared RBAC matrix as each
  feature landed, following the existing granular pattern.
- **Web follows the established container/presentational split** from the
  users admin (PR #16): page containers own TanStack Query; components under
  `components/inventory`, `components/occupancy`, `components/allocations`
  are prop-driven and tested without the API. New shared `Drawer` primitive
  hosts the create/edit forms.

### Verification at end of Phase 2A

- PRs #18–#27 merged sequentially into `main`, each with green
  lint/typecheck/vitest (and `next build` for web PRs).
- New tests: blocks 9, rooms 7, allocations 7, waitlist 7, room-swaps 7,
  occupancy 4, web inventory 9, web heatmap 6, web allocations 9, rooms
  lifecycle integration 10.

## Phase 1 — Batch 1 (2026-12-14)

### Prompt

> Read AGENTS.md strictly and follow the Git & Atomic PR workflow for every
> step. Execute Phase 1 Batch 1 as 8 separate, sequential feature branches
> and PRs merged into main: (1) monorepo scaffold, (2) GitHub Actions CI,
> (3) shared RBAC types, (4) API core bootstrap, (5) Prisma schema core,
> (6) API auth + RBAC, (7) web editorial theme, (8) architecture docs.
> Execute one PR at a time: branch → atomic commits → verify → push →
> `gh pr create` → merge → pull main → next PR.

### Execution notes & decisions

- **Empty remote:** the repository had no commits and the instructions file
  was named `AGENTS.md.txt`. Seeded `main` with a single chore commit
  renaming it to `AGENTS.md` (required so PRs have a base branch), then ran
  the eight PRs verbatim. PRs #1–#7 merged with green CI.
- **pnpm:** installed 10.14.0 globally (not present on the dev machine);
  pinned via `packageManager` + CI `pnpm/action-setup`. Added
  `onlyBuiltDependencies` (esbuild, Prisma engines, sharp) so installs are
  reproducible under pnpm's build-script policy.
- **Shared package transport:** `@hms/shared` points `main`/`types` at its
  TypeScript source (`src/index.ts`). Vitest aliases and Next's
  `transpilePackages` consume it directly, so no build-order coupling
  between packages. Trade-off accepted for Phase 1; revisit if a pure-JS
  consumer appears.
- **Crypto without dependencies:** password hashing (scrypt), HS256 access
  tokens and refresh-token hashing use `node:crypto` only — fewer supply-
  chain dependencies and identical security properties for this scope.
- **Token theft nuance (caught by test):** reuse detection must fire only
  for _rotated_ tokens (`replacedById != null`). A logged-out token is
  revoked with no replacement and must not nuke the user's other sessions.
  The first implementation failed its own logout test; fixed in the same PR.
- **Repository port:** the auth service depends on an `AuthRepository`
  interface (Prisma in production, in-memory in tests). This keeps unit
  tests database-free and sets the pattern for later modules.
- **Access-token reload:** `authenticate` re-loads the user after signature
  verification so deactivation is immediate; a stateless JWT alone was
  judged insufficient for a hostel admin tool.
- **Prisma migration without a database:** generated the initial migration
  with `prisma migrate diff --from-empty --to-schema-datamodel … --script`
  and verified the schema with `prisma validate`/`generate`. CI generates
  the client (dummy `DATABASE_URL`) so typechecking `apps/api` works
  without Postgres.
- **Server/client boundary (caught by build):** Next.js refuses to pass
  `render` functions from a Server Component into the client `DataTable`;
  the placeholder home page is therefore a client component, and feature
  pages will use explicit client wrappers for callback-heavy tables.
- **Strictness:** `strict`, `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes` are on from day one; the latter surfaced
  (and fixed) two optional-field bugs in the auth module.
- **Deferred deps:** React Hook Form / TanStack Query (web) and Redis are
  in the target stack but were not added as unused dependencies; they land
  with the first pages/features that genuinely use them.

### Verification at end of Batch 1

- 65 tests passing (14 shared, 35 api, 16 web), lint + typecheck clean,
  `next build` succeeds, CI green on every PR.

### Next prompts (backlog)

- Users module (admin provisioning of staff) on the auth foundations.
- Rooms module: blocks/floors/rooms/beds CRUD + occupancy reads.
- Allocations with waitlist promotion; gate passes with approval SLA.
- Mess menus + meal opt-outs with rebate math; complaints with SLA breach
  detection; fee invoices with part-payment tracking; visitors; audit log
  middleware. Each as its own atomic PR per AGENTS.md.
