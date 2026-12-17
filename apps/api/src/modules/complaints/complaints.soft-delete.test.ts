import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryComplaintsRepository } from "./complaints.repository.js";
import { createComplaintsRouter } from "./complaints.routes.js";
import { ComplaintsService } from "./complaints.service.js";

const SECRET = "complaint-soft-delete-secret-32c";
const PASSWORD = "Str0ng!Pass99";

async function setup() {
  const users = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(users);
  const usersRepository = new InMemoryUsersRepository(users);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const complaintsService = new ComplaintsService(
    new InMemoryComplaintsRepository(),
    usersRepository,
  );
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    complaintsRouter: createComplaintsRouter(complaintsService, auth),
  });

  async function makeUser(email: string, role: "STUDENT" | "WARDEN") {
    const user = await usersRepository.createUser({
      fullName: email,
      email,
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role,
    });
    const login = await authService.login({ email, password: PASSWORD });
    if (!("tokens" in login)) throw new Error(`expected session for ${email}`);
    return { user, token: login.tokens.accessToken };
  }

  const student = await makeUser("stu@example.com", "STUDENT");
  const warden = await makeUser("warden@example.com", "WARDEN");

  const created = await supertest(app)
    .post("/api/v1/complaints")
    .set("Authorization", `Bearer ${student.token}`)
    .send({
      studentId: student.user.id,
      category: "FURNITURE",
      title: "Broken chair",
      description: "Chair leg snapped off",
      priority: "LOW",
    })
    .expect(201);
  const complaintId = (created.body as { data: { id: string } }).data.id;

  return { app, student, warden, complaintId };
}

describe("complaint soft delete + restore", () => {
  it("hides deleted complaints everywhere, lists them in trash, and restores", async () => {
    const ctx = await setup();

    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${ctx.complaintId}`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(200);

    // Gone from the normal reads…
    await supertest(ctx.app)
      .get(`/api/v1/complaints/${ctx.complaintId}`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(404);
    const list = await supertest(ctx.app)
      .get("/api/v1/complaints?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    expect((list.body as { meta: { total: number } }).meta.total).toBe(0);

    // …but present in the staff trash, and invisible there to students.
    const trash = await supertest(ctx.app)
      .get("/api/v1/complaints/trashed?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(200);
    const trashBody = trash.body as {
      data: Array<{ id: string; deletedAt: string | null }>;
      meta: { total: number };
    };
    expect(trashBody.meta.total).toBe(1);
    expect(trashBody.data[0]?.id).toBe(ctx.complaintId);
    expect(trashBody.data[0]?.deletedAt).toBeTruthy();

    await supertest(ctx.app)
      .get("/api/v1/complaints/trashed?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(403);

    // Students cannot restore (no complaints:delete, and service-enforced).
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${ctx.complaintId}/restore`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .send({})
      .expect(403);

    // Warden restores; the complaint is fully visible again.
    const restored = await supertest(ctx.app)
      .post(`/api/v1/complaints/${ctx.complaintId}/restore`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .send({})
      .expect(200);
    expect((restored.body as { data: { deletedAt: string | null } }).data.deletedAt).toBeNull();

    await supertest(ctx.app)
      .get(`/api/v1/complaints/${ctx.complaintId}`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    const trashAfter = await supertest(ctx.app)
      .get("/api/v1/complaints/trashed?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(200);
    expect((trashAfter.body as { meta: { total: number } }).meta.total).toBe(0);
  });

  it("409s restoring a live complaint and 404s deleting twice", async () => {
    const ctx = await setup();

    await supertest(ctx.app)
      .post(`/api/v1/complaints/${ctx.complaintId}/restore`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .send({})
      .expect(409);

    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${ctx.complaintId}`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(200);
    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${ctx.complaintId}`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(404);
  });
});
