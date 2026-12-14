import supertest from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { auditLogger } from "../audit/audit.middleware.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { createAuditRouter } from "../audit/audit.routes.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { createUsersRouter } from "../users/users.routes.js";
import { UsersService } from "../users/users.service.js";
import { authenticate } from "./auth.middleware.js";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { createAuthRouter } from "./auth.routes.js";
import { hashPassword } from "./auth.security.js";
import { AuthService } from "./auth.service.js";
import type { UserRecord } from "./auth.types.js";

const SECRET = "integration-secret-at-least-32-characters";
const PASSWORD = "Str0ng!Pass99";
const STUDENT = { fullName: "Stu Dent", email: "stu@example.com", password: PASSWORD };

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/**
 * Full auth lifecycle against the real app wiring (auth + users + audit),
 * with the in-memory adapters sharing one user store — the same shape
 * production gets from both Prisma adapters hitting the `users` table.
 * The `it` blocks are intentionally sequential steps of one lifecycle.
 */
describe("auth lifecycle integration", () => {
  let request: ReturnType<typeof supertest>;
  let studentId: string;
  let studentTokens: TokenPair;
  let adminTokens: TokenPair;

  beforeAll(async () => {
    const sharedUsers = new Map<string, UserRecord>();
    const authRepository = new InMemoryAuthRepository(sharedUsers);
    const usersRepository = new InMemoryUsersRepository(sharedUsers);
    const authService = new AuthService(authRepository, {
      jwtSecret: SECRET,
      accessExpiresIn: "15m",
      refreshExpiresInDays: 30,
    });
    const auditService = new AuditService(new InMemoryAuditRepository());
    const authenticateMiddleware = authenticate(SECRET, authRepository);

    // Seed the administrator directly in the shared store.
    await usersRepository.createUser({
      fullName: "Root Admin",
      email: "admin@example.com",
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role: "ADMIN",
    });

    const app = createApp({
      auditMiddleware: auditLogger(auditService),
      authRouter: createAuthRouter(authService, authenticateMiddleware),
      usersRouter: createUsersRouter(new UsersService(usersRepository), authenticateMiddleware),
      auditRouter: createAuditRouter(auditService, authenticateMiddleware),
    });
    request = supertest(app);
  });

  it("registers a student, rejecting duplicates and weak passwords", async () => {
    const registered = await request.post("/api/v1/auth/register").send(STUDENT).expect(201);
    studentId = registered.body.data.user.id as string;
    studentTokens = registered.body.data.tokens as TokenPair;
    expect(registered.body.data.user.role).toBe("STUDENT");

    await request.post("/api/v1/auth/register").send(STUDENT).expect(409);
    const weak = await request
      .post("/api/v1/auth/register")
      .send({ ...STUDENT, email: "weak@example.com", password: "weak" })
      .expect(422);
    expect(weak.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("guards /me: 401 anonymous, 200 with a valid access token", async () => {
    const anonymous = await request.get("/api/v1/auth/me").expect(401);
    expect(anonymous.body).toMatchObject({
      success: false,
      error: { code: "UNAUTHORIZED" },
    });

    const me = await request
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${studentTokens.accessToken}`)
      .expect(200);
    expect(me.body.data.email).toBe(STUDENT.email);
  });

  it("enforces RBAC on the users API: student 403, anonymous 401", async () => {
    await request.get("/api/v1/users").expect(401);
    const forbidden = await request
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${studentTokens.accessToken}`)
      .expect(403);
    expect(forbidden.body.error.code).toBe("FORBIDDEN");

    await request
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${studentTokens.accessToken}`)
      .send({
        fullName: "Sneaky Staff",
        email: "sneaky@example.com",
        password: PASSWORD,
        role: "ADMIN",
      })
      .expect(403);
  });

  it("logs the seeded admin in and provisions a warden", async () => {
    const login = await request
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: PASSWORD })
      .expect(200);
    adminTokens = login.body.data.tokens as TokenPair;
    expect(login.body.data.user.role).toBe("ADMIN");

    const created = await request
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${adminTokens.accessToken}`)
      .send({
        fullName: "Wanda Warden",
        email: "warden@example.com",
        password: PASSWORD,
        gender: "FEMALE",
        role: "WARDEN",
      })
      .expect(201);
    expect(created.body.data).toMatchObject({
      role: "WARDEN",
      isActive: true,
    });
  });

  it("applies a role change immediately to previously issued tokens", async () => {
    const promoted = await request
      .patch(`/api/v1/users/${studentId}/role`)
      .set("Authorization", `Bearer ${adminTokens.accessToken}`)
      .send({ role: "CARETAKER" })
      .expect(200);
    expect(promoted.body.data.role).toBe("CARETAKER");

    // The student's pre-promotion access token now resolves to CARETAKER.
    const me = await request
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${studentTokens.accessToken}`)
      .expect(200);
    expect(me.body.data.role).toBe("CARETAKER");
  });

  it("rotates refresh tokens and revokes every session on reuse", async () => {
    const rotated = await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: studentTokens.refreshToken })
      .expect(200);
    const newTokens = rotated.body.data.tokens as TokenPair;
    expect(newTokens.refreshToken).not.toBe(studentTokens.refreshToken);

    // Replaying the rotated-out token is treated as theft.
    await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: studentTokens.refreshToken })
      .expect(401);

    // Every session (including the freshly rotated one) is now revoked.
    await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: newTokens.refreshToken })
      .expect(401);

    // A fresh password login still works.
    const relogin = await request
      .post("/api/v1/auth/login")
      .send({ email: STUDENT.email, password: PASSWORD })
      .expect(200);
    studentTokens = relogin.body.data.tokens as TokenPair;
  });

  it("deactivation blocks login, /me and refresh immediately", async () => {
    await request
      .patch(`/api/v1/users/${studentId}/status`)
      .set("Authorization", `Bearer ${adminTokens.accessToken}`)
      .send({ isActive: false })
      .expect(200);

    await request
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${studentTokens.accessToken}`)
      .expect(401);
    await request
      .post("/api/v1/auth/login")
      .send({ email: STUDENT.email, password: PASSWORD })
      .expect(403);
    await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: studentTokens.refreshToken })
      .expect(401);
  });

  it("logout revokes the presented refresh token", async () => {
    const secondSession = await request
      .post("/api/v1/auth/login")
      .send({ email: "admin@example.com", password: PASSWORD })
      .expect(200);
    const tokens = secondSession.body.data.tokens as TokenPair;

    await request
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .send({ refreshToken: tokens.refreshToken })
      .expect(200);

    await request
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: tokens.refreshToken })
      .expect(401);
  });

  it("records the lifecycle in the audit trail, readable only by auditors", async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));

    const denied = await request.get("/api/v1/audit-logs").expect(401);
    expect(denied.body.error.code).toBe("UNAUTHORIZED");

    const trail = await request
      .get("/api/v1/audit-logs?limit=100")
      .set("Authorization", `Bearer ${adminTokens.accessToken}`)
      .expect(200);
    const actions = (trail.body.data as { action: string }[]).map((entry) => entry.action);
    expect(actions).toContain("LOGIN");
    expect(actions).toContain("CREATE");
    expect(actions).toContain("UPDATE");
  });
});
