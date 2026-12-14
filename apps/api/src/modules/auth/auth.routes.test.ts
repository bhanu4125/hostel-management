import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { authenticate } from "./auth.middleware.js";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { createAuthRouter } from "./auth.routes.js";
import { AuthService } from "./auth.service.js";

const SECRET = "routes-test-secret-at-least-32-chars";

function buildTestApp() {
  const repository = new InMemoryAuthRepository();
  const service = new AuthService(repository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  return createApp({
    authRouter: createAuthRouter(service, authenticate(SECRET, repository)),
  });
}

const REGISTER_BODY = {
  fullName: "Asha Rao",
  email: "asha@example.com",
  password: "Str0ng!Pass99",
};

describe("auth routes", () => {
  it("registers, returns tokens, and serves /me with the access token", async () => {
    const request = supertest(buildTestApp());
    const registered = await request.post("/api/v1/auth/register").send(REGISTER_BODY).expect(201);

    expect(registered.body.data.user.role).toBe("STUDENT");
    const { accessToken } = registered.body.data.tokens as { accessToken: string };

    const me = await request
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    expect(me.body.data.email).toBe("asha@example.com");

    const anonymous = await request.get("/api/v1/auth/me").expect(401);
    expect(anonymous.body.error.code).toBe("UNAUTHORIZED");

    const badToken = await request
      .get("/api/v1/auth/me")
      .set("Authorization", "Bearer not.a.token")
      .expect(401);
    expect(badToken.body.success).toBe(false);
  });

  it("validates input and reports field errors", async () => {
    const request = supertest(buildTestApp());
    const response = await request
      .post("/api/v1/auth/register")
      .send({ fullName: "A", email: "nope", password: "weak" })
      .expect(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });

  it("runs the full login → refresh rotation → reuse-detection → logout flow", async () => {
    const request = supertest(buildTestApp());
    await request.post("/api/v1/auth/register").send(REGISTER_BODY).expect(201);

    const login = await request
      .post("/api/v1/auth/login")
      .send({ email: REGISTER_BODY.email, password: REGISTER_BODY.password })
      .expect(200);
    const firstRefresh: string = login.body.data.tokens.refreshToken;

    const rotated = await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: firstRefresh })
      .expect(200);
    const secondRefresh: string = rotated.body.data.tokens.refreshToken;
    expect(secondRefresh).not.toBe(firstRefresh);

    // Replaying the rotated-out token revokes every session, including the new one.
    await request.post("/api/v1/auth/refresh").send({ refreshToken: firstRefresh }).expect(401);
    await request.post("/api/v1/auth/refresh").send({ refreshToken: secondRefresh }).expect(401);

    const relogin = await request
      .post("/api/v1/auth/login")
      .send({ email: REGISTER_BODY.email, password: REGISTER_BODY.password })
      .expect(200);
    await request
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${relogin.body.data.tokens.accessToken}`)
      .send({ refreshToken: relogin.body.data.tokens.refreshToken })
      .expect(200);
    await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: relogin.body.data.tokens.refreshToken })
      .expect(401);
  });

  it("rejects a wrong password with the generic 401 envelope", async () => {
    const request = supertest(buildTestApp());
    await request.post("/api/v1/auth/register").send(REGISTER_BODY).expect(201);
    const response = await request
      .post("/api/v1/auth/login")
      .send({ email: REGISTER_BODY.email, password: "Wr0ng!Pass99" })
      .expect(401);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Invalid email or password" },
    });
  });
});
