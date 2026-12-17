import { describe, expect, it, vi } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { CacheService } from "../../cache/cache.service.js";
import { MemoryKeyValueStore } from "../../cache/redis-client.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { ExecutiveAnalyticsService } from "./executive-analytics.service.js";
import { createExecutiveAnalyticsRouter } from "./executive-analytics.routes.js";
import type { ExecutiveAnalyticsRepository } from "./executive-analytics.repository.js";
import type { AnalyticsSnapshot } from "./executive-analytics.types.js";

const SECRET = "executive-routes-secret-at-least-32ch";

const EMPTY_SNAPSHOT: AnalyticsSnapshot = {
  occupancy: { blocks: [], floors: [], rooms: [], beds: [], activeAllocations: [] },
  invoices: [],
  complaints: [],
  messDays: [],
};

async function setup() {
  const sharedUsers = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(sharedUsers);
  const usersRepository = new InMemoryUsersRepository(sharedUsers);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const getSnapshot = vi.fn(async () => EMPTY_SNAPSHOT);
  const service = new ExecutiveAnalyticsService(
    { getSnapshot } as unknown as ExecutiveAnalyticsRepository,
    new CacheService(new MemoryKeyValueStore()),
    () => new Date("2026-12-15T10:00:00.000Z"),
  );
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    executiveAnalyticsRouter: createExecutiveAnalyticsRouter(service, auth),
  });

  async function makeUser(email: string, role: "STUDENT" | "ADMIN") {
    await usersRepository.createUser({
      fullName: email,
      email,
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role,
    });
    const login = await authService.login({ email, password: "Str0ng!Pass99" });
    if (!("tokens" in login)) throw new Error(`expected session for ${email}`);
    return login.tokens.accessToken;
  }

  return {
    app,
    getSnapshot,
    adminToken: await makeUser("admin@example.com", "ADMIN"),
    studentToken: await makeUser("stu@example.com", "STUDENT"),
  };
}

describe("executive analytics routes", () => {
  it("serves the overview to admins, caches it, and refreshes on demand", async () => {
    const ctx = await setup();

    await supertest(ctx.app).get("/api/v1/executive-analytics/overview").expect(401);
    // Students lack analytics:read.
    await supertest(ctx.app)
      .get("/api/v1/executive-analytics/overview")
      .set("Authorization", `Bearer ${ctx.studentToken}`)
      .expect(403);

    const first = await supertest(ctx.app)
      .get("/api/v1/executive-analytics/overview?days=7")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .expect(200);
    const data = (first.body as { data: { windowDays: number } }).data;
    expect(data.windowDays).toBe(7);
    expect(ctx.getSnapshot).toHaveBeenCalledTimes(1);

    // Second call is served from cache (no new snapshot pull)…
    await supertest(ctx.app)
      .get("/api/v1/executive-analytics/overview?days=7")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .expect(200);
    expect(ctx.getSnapshot).toHaveBeenCalledTimes(1);

    // …until refresh=true busts it.
    await supertest(ctx.app)
      .get("/api/v1/executive-analytics/overview?days=7&refresh=true")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .expect(200);
    expect(ctx.getSnapshot).toHaveBeenCalledTimes(2);

    // Invalid window sizes are validation errors.
    await supertest(ctx.app)
      .get("/api/v1/executive-analytics/overview?days=9999")
      .set("Authorization", `Bearer ${ctx.adminToken}`)
      .expect(422);
  });
});
