import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { authenticate } from "../modules/auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../modules/auth/auth.repository.js";
import { createAuthRouter } from "../modules/auth/auth.routes.js";
import { AuthService } from "../modules/auth/auth.service.js";
import { generateCsrfToken } from "./csrf.js";

const SECRET = "csrf-test-secret-at-least-32-chars!!";
function buildApp() {
  const repository = new InMemoryAuthRepository();
  const service = new AuthService(repository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  return createApp({
    corsOrigins: ["http://localhost:3000"],
    authRouter: createAuthRouter(service, authenticate(SECRET, repository)),
  });
}

describe("CSRF protection", () => {
  const app = buildApp();
  const ORIGIN = { Origin: "http://localhost:3000" };

  it("issues a CSRF token cookie from /auth/csrf", async () => {
    const res = await supertest(app).get("/api/v1/auth/csrf").expect(200);
    expect(res.body.data.csrfToken).toMatch(/^[0-9a-f]{64}$/);
    const setCookie = res.headers["set-cookie"];
    const header = Array.isArray(setCookie) ? (setCookie[0] ?? "") : (setCookie ?? "");
    expect(header).toContain(`hms_csrf=${res.body.data.csrfToken}`);
    expect(header).not.toContain("HttpOnly");
  });

  it("blocks browser-shaped mutations without a matching token", async () => {
    const res = await supertest(app)
      .post("/api/v1/auth/logout")
      .set(ORIGIN)
      .send({ fullName: "X" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_FAILED");
  });

  it("allows mutations with a matching double-submit token", async () => {
    const token = generateCsrfToken();
    const res = await supertest(app)
      .post("/api/v1/auth/logout")
      .set(ORIGIN)
      .set("Cookie", `hms_csrf=${token}`)
      .set("x-csrf-token", token)
      .send({ fullName: "X" });
    // Past CSRF → downstream auth rejects (401), not 403 CSRF.
    expect(res.status).toBe(401);
  });

  it("rejects disallowed origins even with a token", async () => {
    const token = generateCsrfToken();
    const res = await supertest(app)
      .post("/api/v1/auth/logout")
      .set("Origin", "https://evil.example.com")
      .set("Cookie", `hms_csrf=${token}`)
      .set("x-csrf-token", token)
      .send({ fullName: "X" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_FAILED");
  });

  it("leaves header-less API clients and credential endpoints alone", async () => {
    const noOrigin = await supertest(app).post("/api/v1/auth/logout").send({ fullName: "X" });
    expect(noOrigin.status).toBe(401); // auth, not CSRF

    const login = await supertest(app)
      .post("/api/v1/auth/login")
      .set(ORIGIN)
      .send({ email: "nobody@example.com", password: "whatever1" });
    expect(login.status).not.toBe(403);
  });
});
