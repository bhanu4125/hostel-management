# Hostel Management System (HMS) — Technical Specification

## 1. Overview
The Hostel Management System (HMS) is a modular, production-grade full-stack institutional platform managing the complete student and hostel lifecycle: master inventory (blocks, floors, rooms, beds), bed allocations with FIFO waitlist auto-promotion and room swaps, digital gate passes with signed QR verification and curfew monitoring, night roll-call, mess menu scheduling with meal opt-out rebates and headcount forecasting, maintenance complaints with priority SLAs, fee invoicing with automated late fines and printable receipts, visitor logs, targeted notices, executive analytics, and an immutable audit trail.

## 2. Monorepo Architecture
- `apps/web`: Next.js 15 (App Router), TypeScript (`strict: true`), Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Vitest + React Testing Library, Playwright E2E.
- `apps/api`: Node.js 22, Express 4, TypeScript (`strict: true`), Prisma ORM, PostgreSQL 16, Redis 7 (with in-memory fallback), Zod, Helmet, Vitest + Supertest.
- `packages/shared`: `@hms/shared` — 6-role RBAC permission matrix, API response envelopes (`success`/`failure`), pagination helpers, and shared Zod schemas.

### Backend Module Convention
Every domain feature under `apps/api/src/modules/<feature>/` is split into single-responsibility files:
- `<feature>.routes.ts`
- `<feature>.controller.ts`
- `<feature>.service.ts`
- `<feature>.repository.ts` (interface + Prisma adapter + in-memory adapter)
- `<feature>.validator.ts`
- `<feature>.types.ts`
- `<feature>.service.test.ts` (and `<feature>.routes.test.ts` where applicable)

## 3. RBAC Roles (6 Actors)
| Role | Primary Responsibilities |
| --- | --- |
| `ADMIN` | Full system access (`ALL_PERMISSIONS`), user provisioning, role assignment, audit log viewer, executive analytics |
| `WARDEN` | Allocations, waitlist & room-swap approvals, gate pass approvals, night roll-call, notices, occupancy |
| `STUDENT` | View room/allocation, request gate passes & room swaps, opt-out of meals, submit complaints, view/pay fees |
| `MESS_MANAGER` | Weekly/special mess menus, diner headcount forecasting, meal feedback review |
| `CARETAKER` | Maintenance ticket triage & resolution, visitor check-in/out, security QR gate verification |
| `ACCOUNTANT` | Fee invoice generation, payment recording, late-fine calculation, receipts, financial exports |

## 4. Visual Design System
- **Deep Navy Primary:** `#141236` (announcement bar, primary navbar CTA pill, active sidebar navigation)
- **Crimson Red Accent:** `#E31E24` (brand wordmark, hero CTA pill, feature icons, support FAB, badges)
- **Pure White Surface:** `#FFFFFF` (navbar, elevated cards, modals, data tables)
- **App Canvas Background:** `#F8FAFC` (internal dashboard canvas)
- **Typography & Borders:** `#0F172A` primary ink, `#475569` secondary ink, `#E2E8F0` crisp 1px borders
- **Semantic Status:** `#15803D` (occupied/approved/paid), `#D97706` (pending/waitlist), `#DC2626` (overdue/curfew/SLA breach)

## 5. Quality & CI Gates
Every PR must pass `.github/workflows/ci.yml`:
1. `pnpm lint` (ESLint 9 flat config)
2. `pnpm typecheck` (`tsc --noEmit` across all workspaces)
3. `pnpm test:coverage` (Vitest unit, integration, and component tests)
4. `pnpm --filter @hms/web run build` + `pnpm --filter @hms/web run bundle:check`
5. Playwright E2E smoke suite against live Postgres + API + Web
