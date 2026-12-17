import { defineConfig, devices } from "@playwright/test";

/**
 * Browser smoke tests against the real stack: API (tsx, port 4000) +
 * production web build (port 3000) + a seeded Postgres. CI provisions the
 * database, runs migrations + seed, builds the web app, then runs these.
 * Locally: start Postgres (see docker-compose.yml), migrate + seed, build,
 * then `pnpm exec playwright test`.
 */
const DATABASE_URL =
  process.env["DATABASE_URL"] ??
  "postgresql://postgres:postgres@localhost:5432/hostel_management?schema=public";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm exec tsx src/index.ts",
      cwd: "../api",
      url: "http://127.0.0.1:4000/health",
      reuseExistingServer: !process.env["CI"],
      timeout: 120_000,
      env: {
        DATABASE_URL,
        JWT_SECRET: process.env["JWT_SECRET"] ?? "playwright-e2e-secret-at-least-32ch",
        // The browser runs on 127.0.0.1:3000 — outside the default CORS origin.
        WEB_ORIGIN: "http://127.0.0.1:3000,http://localhost:3000",
        API_PORT: "4000",
        NODE_ENV: "test",
      },
    },
    {
      command: "pnpm exec next start -p 3000",
      url: "http://127.0.0.1:3000/login",
      reuseExistingServer: !process.env["CI"],
      timeout: 120_000,
    },
  ],
});
