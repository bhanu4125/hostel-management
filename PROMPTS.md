# PROMPTS.md — decision & prompt log

Major architectural decisions and prompt iterations, per AGENTS.md rule 6.
Newest entries first within each phase.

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
