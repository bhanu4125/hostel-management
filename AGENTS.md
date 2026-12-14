# AGENTS.md — Hostel Management System (HMS)

## Repository & Goal
- Remote: `https://github.com/bhanu4125/hostel-management`
- Objective: Production-grade, modular full-stack Hostel Management System engineered for high maintainability, test coverage, and clean Git history (target: 25,000+ authored LOC, 130+ PRs, 180+ atomic commits).

## Tech Stack & Structure
- `apps/api`: Node.js, Express, TypeScript (`strict: true`), Prisma ORM, PostgreSQL, Redis, Zod, Vitest + Supertest.
- `apps/web`: Next.js (App Router), TypeScript (`strict: true`), Tailwind CSS, React Hook Form + Zod, TanStack Query, Vitest + Testing Library.
- `packages/shared`: Shared TypeScript interfaces, enums, RBAC permission matrices, and Zod validation schemas.

## Architecture Rules (Strict)
1. **Single-Responsibility Modules:** Every backend feature in `apps/api/src/modules/<feature>/` must be split into:
   - `<feature>.routes.ts`
   - `<feature>.controller.ts`
   - `<feature>.service.ts`
   - `<feature>.repository.ts`
   - `<feature>.validator.ts`
   - `<feature>.types.ts`
   - `<feature>.service.test.ts`
2. **No Monolithic Files:** Keep files focused (ideally 80–250 lines). Extract helpers, mappers, and UI sub-components cleanly.
3. **Co-Located Tests:** Every service, utility, and critical UI component must ship with unit/integration tests in the same PR. Do not skip tests.
4. **High Source-to-Config Ratio:** Write genuine domain logic (waitlist promotion, mess rebate math, SLA breach detection, fine calculators, RBAC guards). Never pad with boilerplate or generated junk.

## UI & Visual Direction (`apps/web`)
- Minimal, warm, high-contrast editorial interface.
- Palette: `#FAF8F5` primary surface, `#F2EFE9` secondary surface, `#18181B` primary ink, `#52525B` muted ink, `#E4E0D8` hairlines, `#C2410C` primary terracotta accent, `#B45309` warning amber, `#15803D` status green.
- Strictly avoid generic mid-tone blue/teal SaaS templates, heavy drop shadows, or bloated gradients.
- Crisp tabular data tables, keyboard-friendly forms, clear empty/loading/error states.

## Git & Atomic PR Workflow (Mandatory)
For every task or sub-feature:
1. Pull latest `main` and create a focused branch: `feat/<scope>-<short-name>`, `test/<scope>`, `fix/<scope>`, `refactor/<scope>`, `ci/<scope>`, or `docs/<scope>`.
2. Make 1–3 small, logical, conventional commits per branch (e.g., `feat(rooms): add bed allocation service with waitlist fallback`, `test(rooms): cover waitlist promotion edge cases`).
3. Run typecheck, lint, and tests locally before pushing.
4. Push branch and open a PR using `gh pr create --fill` with a concise summary + test checklist, then merge via `gh pr merge --merge --delete-branch` once checks pass.
5. Never bundle multiple unrelated modules into a single mega-PR.
6. Log major architectural decisions and prompt iterations in `PROMPTS.md`.