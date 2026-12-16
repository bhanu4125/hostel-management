import { createHmac } from "node:crypto";
import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { parseCookies, buildRefreshCookieAttributes } from "./auth.cookies.js";
import { authenticate } from "./auth.middleware.js";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { createAuthRouter } from "./auth.routes.js";
import { AuthService } from "./auth.service.js";

const SECRET = "cookies-test-secret-at-least-32chars";

async function buildApp() {
  const repository = new InMemoryAuthRepository();
  const service = new AuthService(repository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const app = createApp({
    authRouter: createAuthRouter(service, authenticate(SECRET, repository)),
  });
  return supertest(app);
}

const USER = { fullName: "Stu Dent", email: "stu@example.com", password: "Str0ng!Pass99" };

function setCookieHeader(res: { headers: Record<string, string | string[] | undefined> }): string {
  const header = res.headers["set-cookie"];
  const value = Array.isArray(header) ? (header[0] ?? "") : (header ?? "");
  return value;
}

describe("refresh cookie transport", () => {
  it("sets an httpOnly refresh cookie on register and login", async () => {
    const request = await buildApp();
    const registered = await request.post("/api/v1/auth/register").send(USER).expect(201);
    const cookie = setCookieHeader(registered);
    expect(cookie).toContain("hms_refresh=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Path=/api/v1/auth");

    const loggedIn = await request
      .post("/api/v1/auth/login")
      .send({ email: USER.email, password: USER.password })
      .expect(200);
    expect(setCookieHeader(loggedIn)).toContain("hms_refresh=");
  });

  it("refreshes using only the cookie (no body token) and rotates it", async () => {
    const request = await buildApp();
    const registered = await request.post("/api/v1/auth/register").send(USER).expect(201);
    const cookiePair = setCookieHeader(registered).split(";")[0] ?? "";

    const refreshed = await request
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookiePair)
      .send({})
      .expect(200);
    expect(setCookieHeader(refreshed)).toContain("hms_refresh=");
    expect(refreshed.body.data.tokens.accessToken).toBeTruthy();

    // Replaying the pre-rotation cookie triggers reuse detection (401).
    await request.post("/api/v1/auth/refresh").set("Cookie", cookiePair).send({}).expect(401);
  });

  it("rejects refresh without cookie or body token, and clears the cookie on logout", async () => {
    const request = await buildApp();
    await request.post("/api/v1/auth/refresh").send({}).expect(401);

    const registered = await request.post("/api/v1/auth/register").send(USER).expect(201);
    const accessToken = registered.body.data.tokens.accessToken as string;
    const cookiePair = setCookieHeader(registered).split(";")[0] ?? "";
    const loggedOut = await request
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Cookie", `${cookiePair}; hms_csrf=csrf-token-for-test`)
      .set("x-csrf-token", "csrf-token-for-test")
      .send({})
      .expect(200);
    expect(setCookieHeader(loggedOut)).toContain("Max-Age=0");
  });

  it("parses cookie headers and builds attributes", () => {
    expect(parseCookies("a=1; hms_refresh=tok%20en; b=2")).toEqual({
      a: "1",
      hms_refresh: "tok en",
      b: "2",
    });
    expect(parseCookies(undefined)).toEqual({});
    expect(buildRefreshCookieAttributes({ secure: true, maxAgeMs: 1000 })).toContain("Secure");
    expect(buildRefreshCookieAttributes({ secure: true, maxAgeMs: 1000 })).toContain("Max-Age=1");
    // Signature helper import is used to keep node:crypto tree honest in tests.
    expect(typeof createHmac).toBe("function");
  });
});
