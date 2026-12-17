import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryComplaintsRepository } from "../complaints/complaints.repository.js";
import { InMemoryFilesRepository } from "../files/files.repository.js";
import { InMemoryNotificationsRepository } from "../notifications/notifications.repository.js";
import { InMemoryUsersRepository } from "./users.repository.js";
import { createUsersRouter } from "./users.routes.js";
import { UsersService } from "./users.service.js";

const SECRET = "users-privacy-secret-at-least-32ch";
const PASSWORD = "Str0ng!Pass99";

async function setup() {
  const sharedUsers = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(sharedUsers);
  const usersRepository = new InMemoryUsersRepository(sharedUsers);
  const complaintsRepository = new InMemoryComplaintsRepository();
  const notificationsRepository = new InMemoryNotificationsRepository();
  const filesRepository = new InMemoryFilesRepository();
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const usersService = new UsersService(usersRepository, {
    complaints: complaintsRepository,
    notifications: notificationsRepository,
    files: filesRepository,
  });
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    usersRouter: createUsersRouter(usersService, auth),
  });

  async function makeUser(email: string, role: "STUDENT" | "WARDEN" | "ADMIN") {
    const user = await usersRepository.createUser({
      fullName: email,
      email,
      passwordHash: hashPassword(PASSWORD),
      phone: "+91 90000 00000",
      gender: "OTHER",
      role,
    });
    const login = await authService.login({ email, password: PASSWORD });
    if (!("tokens" in login)) throw new Error(`expected session for ${email}`);
    return { user, token: login.tokens.accessToken };
  }

  const student = await makeUser("stu@example.com", "STUDENT");
  const other = await makeUser("other@example.com", "STUDENT");
  const warden = await makeUser("warden@example.com", "WARDEN");
  const admin = await makeUser("admin@example.com", "ADMIN");

  await complaintsRepository.create({
    studentId: student.user.id,
    roomId: null,
    blockId: null,
    category: "ELECTRICAL",
    title: "Fan broken",
    description: "Ceiling fan stopped",
    priority: "HIGH",
  });
  await complaintsRepository.create({
    studentId: other.user.id,
    roomId: null,
    blockId: null,
    category: "PLUMBING",
    title: "Other student tap",
    description: "Not yours to see",
    priority: "LOW",
  });
  await notificationsRepository.create({
    userId: student.user.id,
    title: "Complaint assigned",
    body: "A technician was assigned",
  });
  await filesRepository.create({
    ownerId: student.user.id,
    filename: "leak.jpg",
    mimeType: "image/jpeg",
    size: 42,
    storageKey: `${student.user.id}/secret-key.jpg`,
    entityType: "Complaint",
    entityId: "c-1",
  });

  return { app, authService, usersRepository, student, other, warden, admin };
}

describe("student data export and erasure", () => {
  it("exports only the caller's data, without secrets or storage keys", async () => {
    const ctx = await setup();
    const response = await supertest(ctx.app)
      .get("/api/v1/users/me/data-export")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);

    const body = response.body as {
      data: {
        profile: { email: string };
        complaints: Array<{ title: string }>;
        notifications: Array<{ title: string }>;
        files: Array<{ filename: string }>;
      };
    };
    expect(body.data.profile.email).toBe("stu@example.com");
    expect(body.data.complaints.map((c) => c.title)).toEqual(["Fan broken"]);
    expect(body.data.notifications.map((n) => n.title)).toEqual(["Complaint assigned"]);
    expect(body.data.files.map((f) => f.filename)).toEqual(["leak.jpg"]);

    const serialized = JSON.stringify(body.data);
    expect(serialized).not.toContain("passwordHash");
    expect(serialized).not.toContain("totpSecret");
    expect(serialized).not.toContain("secret-key");
    expect(serialized).not.toContain("Other student tap");

    await supertest(ctx.app).get("/api/v1/users/me/data-export").expect(401);
  });

  it("self-erasure anonymizes the account and blocks further login", async () => {
    const ctx = await setup();
    const response = await supertest(ctx.app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    const erased = (
      response.body as { data: { email: string; fullName: string; isActive: boolean } }
    ).data;
    expect(erased.email).toBe(`erased-${ctx.student.user.id}@deleted.local`);
    expect(erased.fullName).toBe("Erased User");
    expect(erased.isActive).toBe(false);

    const stored = await ctx.usersRepository.findUserById(ctx.student.user.id);
    expect(stored?.phone).toBeNull();
    expect(stored?.totpSecret).toBeNull();
    expect(stored?.passwordHash).not.toContain("Str0ng");

    // The erased account can no longer sign in under either identity.
    await expect(
      ctx.authService.login({ email: "stu@example.com", password: PASSWORD }),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("only admins may erase others, and the last admin can never be erased", async () => {
    const ctx = await setup();

    // Warden holds users:update but erasure is self-or-admin at the service.
    await supertest(ctx.app)
      .delete(`/api/v1/users/${ctx.other.user.id}`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(403);

    // Admin erases the other student successfully.
    await supertest(ctx.app)
      .delete(`/api/v1/users/${ctx.other.user.id}`)
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .expect(200);

    // The sole admin cannot erase themselves (would lock the system out).
    await supertest(ctx.app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .expect(403);
  });
});
