# Changelog

All notable changes to the Hostel Management System are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project aims to follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Authentication hardening** — refresh tokens in httpOnly cookies with
  rotation + reuse detection, double-submit CSRF protection, session
  manager API/UI, password change with session revocation, and optional
  TOTP two-factor login (RFC 6238: setup/enable/disable, MFA challenge).
- **Notifications** — per-user inbox with unread tracking, SSE live stream
  with heartbeat, complaint-transition notifications, an email outbox
  (queued delivery with per-row failure recording), and a web notification
  bell with live updates. (PRs #69–#73)
- **Files & media** — validated multipart file storage (mime allow-list,
  size caps, local-disk and in-memory adapters), user avatars, complaint
  attachments, and a curated hostel photo gallery with web page. (PRs #74–#77)
- **Data portability** — CSV exports for users/complaints (formula-injection
  guarded, secret-free column allow-lists), bulk CSV user import with
  per-row reporting, personal-data export bundle, and GDPR-style account
  erasure. (PRs #78–#80)
- **Soft delete** — complaints now soft-delete into a staff trash with
  restore; live reads, lists and SLA scans exclude trashed rows. (PR #81)
- **Metrics** — admin-only `/metrics` endpoint (also `/api/v1/metrics`)
  with per-route request/latency aggregates and memory stats. (PR #86)
- **API documentation** — OpenAPI 3.1 spec served at
  `/api/v1/openapi.json` and rendered as an in-app API reference page.
  (PRs #90–#91)
- **Web platform** — shared loading/error/empty states, dark mode with a
  persisted toggle, installable PWA shell with offline fallback, i18n
  scaffold (en/hi/es catalogs, switcher, fallback + interpolation), and a
  Cmd+K command palette over the role-filtered navigation. (PRs #95–#99)
- **Deployment** — Dockerfiles for API and web plus a Compose stack
  (Postgres, Redis, API, web with healthchecks), and a deployment runbook
  (`DEPLOYMENT.md`). (PRs #92–#93)

### Changed

- Allocation mutations invalidate occupancy and executive-analytics caches
  immediately instead of waiting out their TTLs. (PR #84)
- List-view capacity counts are batched (blocks/floors/rooms) instead of
  per-row queries; visitor host lookups are deduplicated per page. (PR #83)
- SLA breach scans drain complaints in 100-row pages instead of one
  unbounded pull. (PR #85)

### Fixed

- CORS preflight for credentialed browser requests: the API now sends
  `Access-Control-Allow-Credentials` for allow-listed origins (found by the
  Playwright smoke suite, which also covers this end-to-end). (PR #88)

### Infrastructure

- CI runs coverage gates (api ≥75%, web ≥88%, shared ≥95% lines), applies
  the full Prisma migration chain to a real Postgres 16, builds the web
  app, enforces a per-route bundle budget (≤500 kB raw JS), and runs
  Playwright smoke + axe accessibility audits against the seeded stack.
  (PRs #87–#89, #94, #100)

## [1.0.0] — scope of the first release

The 1.0.0 release consolidates Phases 1–4 and the finalization batches:

- **Residency** — blocks/floors/rooms/beds, allocations with waitlist
  promotion, room swaps, occupancy heatmap.
- **Operations** — gate passes with QR verification, night roll-call,
  visitors, notices board.
- **Mess & money** — menus, meal opt-outs with rebate math, headcount
  forecast, meal feedback, fee invoices with part-payments and receipts.
- **Maintenance** — complaints with categories, priorities, assignment and
  SLA breach detection.
- **Platform** — RBAC for six roles, audit logging, executive analytics,
  Helmet/strict-CORS hardening, graceful shutdown, and the modular
  ports-and-adapters architecture documented in `ARCHITECTURE.md`.
