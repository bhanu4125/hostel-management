import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { authenticate } from "./auth.middleware.js";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { createAuthRouter } from "./auth.routes.js";
import { AuthService } from "./auth.service.js";

const SECRET = "sessions-test-secret-at-least-32char";
const USER = { fullName: "Stu Dent", email: "stu@example.com", password: "Str0ng!Pass99" };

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

function cookiePair(res: { headers: Record<string, string | string[] | undefined> }): string {
  const header = res.headers["set-cookie"];
  const value = Array.isArray(header) ? (header[0] ?? "") : (header ?? "");
  return value.split(";")[0] ?? "";
}

describe("session manager API", () => {
  it("lists sessions, marks the current one, and revokes others", async () => {
    const request = await buildApp();
    const registered = await request.post("/api/v1/auth/register").send(USER).expect(201);
    const accessToken = registered.body.data.tokens.accessToken as string;
    const firstCookie = cookiePair(registered);

    // Second login from another "device".
    const secondLogin = await request
      .post("/api/v1/auth/login")
      .set("User-Agent", "OtherDevice/1.0")
      .send({ email: USER.email, password: USER.password })
      .expect(200);
    const secondCookie = cookiePair(secondLogin);

    const listed = await request
      .get("/api/v1/auth/sessions")
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Cookie", firstCookie)
      .expect(200);
    expect(listed.body.data).toHaveLength(2);
    const current = (listed.body.data as { isCurrent: boolean }[]).filter((s) => s.isCurrent);
    expect(current).toHaveLength(1);
    expect(
      listed.body.data.some((s: { userAgent: string | null }) => s.userAgent === "OtherDevice/1.0"),
    ).toBe(true);

    const other = (listed.body.data as { id: string; isCurrent: boolean }[]).find(
      (s) => !s.isCurrent,
    );
    await request
      .delete(`/api/v1/auth/sessions/${other?.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Cookie", firstCookie)
      .set("x-csrf-token", "csrf-x")
      .set("Cookie", `${firstCookie}; hms_csrf=csrf-x`)
      .expect(200);

    // The revoked device can no longer refresh.
    await request.post("/api/v1/auth/refresh").set("Cookie", secondCookie).send({}).expect(401);

    const after = await request
      .get("/api/v1/auth/sessions")
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Cookie", firstCookie)
      .expect(200);
    expect(after.body.data).toHaveLength(1);
  });

  it("404s unknown sessions and requires auth", async () => {
    const request = await buildApp();
    const registered = await request.post("/api/v1/auth/register").send(USER).expect(201);
    const accessToken = registered.body.data.tokens.accessToken as string;
    await request
      .delete("/api/v1/auth/sessions/550e8400-e29b-41d4-a716-446655440000")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(404);
    await request.get("/api/v1/auth/sessions").expect(401);
  });
});
