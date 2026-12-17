import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../app.js";
import { authenticate } from "../modules/auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../modules/auth/auth.repository.js";
import { createAuthRouter } from "../modules/auth/auth.routes.js";
import { hashPassword } from "../modules/auth/auth.security.js";
import { AuthService } from "../modules/auth/auth.service.js";
import type { UserRecord } from "../modules/auth/auth.types.js";
import { InMemoryComplaintsRepository } from "../modules/complaints/complaints.repository.js";
import { createComplaintsRouter } from "../modules/complaints/complaints.routes.js";
import { ComplaintsService } from "../modules/complaints/complaints.service.js";
import { InMemoryNotificationsRepository } from "../modules/notifications/notifications.repository.js";
import { createNotificationsRouter } from "../modules/notifications/notifications.routes.js";
import { NotificationsService } from "../modules/notifications/notifications.service.js";
import { InMemoryUsersRepository } from "../modules/users/users.repository.js";
import { createUsersRouter } from "../modules/users/users.routes.js";
import { UsersService } from "../modules/users/users.service.js";

/**
 * Cross-module pagination contract (audit PR #85): every list endpoint
 * shares the same bounds (page ≥ 1, 1 ≤ limit ≤ 100, defaults 1/20), the
 * same envelope ({ data, meta{page,limit,total,totalPages,hasNextPage,
 * hasPreviousPage} }), and out-of-range pages are empty — never errors.
 */
const SECRET = "pagination-contract-secret-32chars";

async function setup() {
  const sharedUsers = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(sharedUsers);
  const usersRepository = new InMemoryUsersRepository(sharedUsers);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const complaintsRepository = new InMemoryComplaintsRepository();
  const notificationsRepository = new InMemoryNotificationsRepository();
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    usersRouter: createUsersRouter(new UsersService(usersRepository), auth),
    complaintsRouter: createComplaintsRouter(
      new ComplaintsService(complaintsRepository, usersRepository),
      auth,
    ),
    notificationsRouter: createNotificationsRouter(
      new NotificationsService(notificationsRepository),
      auth,
      { jwtSecret: SECRET },
    ),
  });

  const passwordHash = hashPassword("Str0ng!Pass99");
  async function makeUser(email: string, role: "STUDENT" | "ADMIN") {
    const user = await usersRepository.createUser({
      fullName: email,
      email,
      passwordHash,
      phone: null,
      gender: "OTHER",
      role,
    });
    const login = await authService.login({ email, password: "Str0ng!Pass99" });
    if (!("tokens" in login)) throw new Error(`expected session for ${email}`);
    return { user, token: login.tokens.accessToken };
  }

  const admin = await makeUser("admin@example.com", "ADMIN");
  const student = await makeUser("stu@example.com", "STUDENT");
  for (let i = 0; i < 25; i += 1) {
    await usersRepository.createUser({
      fullName: `Bulk ${i}`,
      email: `bulk${i}@example.com`,
      passwordHash,
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });
  }
  for (let i = 0; i < 3; i += 1) {
    await complaintsRepository.create({
      studentId: student.user.id,
      roomId: null,
      blockId: null,
      category: "OTHER",
      title: `Ticket ${i}`,
      description: "Something needs fixing",
      priority: "LOW",
    });
    await notificationsRepository.create({
      userId: student.user.id,
      title: `Note ${i}`,
      body: "Body",
    });
  }

  return { app, admin, student };
}

interface PageBody<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

describe("pagination contract", () => {
  it("applies shared defaults, bounds and meta across modules", async () => {
    const ctx = await setup();

    // Defaults: page 1, limit 20 (27 users total: admin + student + 25 bulk).
    const firstPage = await supertest(ctx.app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .expect(200);
    const firstBody = firstPage.body as PageBody<unknown>;
    expect(firstBody.meta).toMatchObject({
      page: 1,
      limit: 20,
      total: 27,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    expect(firstBody.data).toHaveLength(20);

    const secondPage = await supertest(ctx.app)
      .get("/api/v1/users?page=2&limit=20")
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .expect(200);
    const secondBody = secondPage.body as PageBody<unknown>;
    expect(secondBody.data).toHaveLength(7);
    expect(secondBody.meta).toMatchObject({ hasNextPage: false, hasPreviousPage: true });

    // Beyond the end: empty page, same totals — not an error.
    const beyond = await supertest(ctx.app)
      .get("/api/v1/users?page=99&limit=20")
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .expect(200);
    expect((beyond.body as PageBody<unknown>).data).toEqual([]);
    expect((beyond.body as PageBody<unknown>).meta.total).toBe(27);

    // Bounds are enforced identically on every list endpoint.
    for (const path of [
      "/api/v1/users?limit=101",
      "/api/v1/users?limit=0",
      "/api/v1/users?page=0",
    ]) {
      await supertest(ctx.app)
        .get(path)
        .set("Authorization", `Bearer ${ctx.admin.token}`)
        .expect(422);
    }
    await supertest(ctx.app)
      .get("/api/v1/complaints?limit=101")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(422);
    await supertest(ctx.app)
      .get("/api/v1/notifications?limit=0")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(422);

    // Slicing works the same on complaints and notifications.
    const complaintsPage2 = await supertest(ctx.app)
      .get("/api/v1/complaints?page=2&limit=2")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    expect((complaintsPage2.body as PageBody<unknown>).data).toHaveLength(1);
    expect((complaintsPage2.body as PageBody<unknown>).meta).toMatchObject({
      total: 3,
      totalPages: 2,
    });

    const notificationsPage1 = await supertest(ctx.app)
      .get("/api/v1/notifications?limit=2")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    expect((notificationsPage1.body as PageBody<unknown>).data).toHaveLength(2);
    expect((notificationsPage1.body as PageBody<unknown>).meta.hasNextPage).toBe(true);
  });
});
