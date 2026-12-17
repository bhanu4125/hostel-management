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
import { InMemoryBlocksRepository } from "./blocks.repository.js";
import { createBlocksRouter, createFloorsRouter } from "./blocks.routes.js";
import { BlocksService } from "./blocks.service.js";

const SECRET = "blocks-routes-secret-at-least-32char";

async function setup() {
  const sharedUsers = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(sharedUsers);
  const usersRepository = new InMemoryUsersRepository(sharedUsers);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const service = new BlocksService(new InMemoryBlocksRepository());
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    blocksRouter: createBlocksRouter(service, auth),
    floorsRouter: createFloorsRouter(service, auth),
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
    adminToken: await makeUser("admin@example.com", "ADMIN"),
    studentToken: await makeUser("stu@example.com", "STUDENT"),
  };
}

describe("blocks and floors routes", () => {
  it("creates, reads, updates and deactivates blocks and floors over HTTP", async () => {
    const ctx = await setup();
    const asAdmin = { Authorization: `Bearer ${ctx.adminToken}` };

    await supertest(ctx.app).post("/api/v1/blocks").send({ name: "Nope" }).expect(401);
    await supertest(ctx.app)
      .post("/api/v1/blocks")
      .set("Authorization", `Bearer ${ctx.studentToken}`)
      .send({ name: "Student Block" })
      .expect(403);

    const created = await supertest(ctx.app)
      .post("/api/v1/blocks")
      .set(asAdmin)
      .send({ name: "Rosewood" })
      .expect(201);
    const block = (created.body as { data: { id: string; name: string } }).data;
    expect(block.name).toBe("Rosewood");

    // Duplicate (case-insensitive) name → 409.
    await supertest(ctx.app)
      .post("/api/v1/blocks")
      .set(asAdmin)
      .send({ name: "rosewood" })
      .expect(409);

    const list = await supertest(ctx.app).get("/api/v1/blocks").set(asAdmin).expect(200);
    expect((list.body as { meta: { total: number } }).meta.total).toBe(1);

    await supertest(ctx.app)
      .patch(`/api/v1/blocks/${block.id}`)
      .set(asAdmin)
      .send({ description: "North wing" })
      .expect(200);

    // Floors: create, duplicate number 409, list, update, deactivate.
    const floorCreated = await supertest(ctx.app)
      .post(`/api/v1/blocks/${block.id}/floors`)
      .set(asAdmin)
      .send({ floorNumber: 1 })
      .expect(201);
    const floor = (floorCreated.body as { data: { id: string } }).data;
    await supertest(ctx.app)
      .post(`/api/v1/blocks/${block.id}/floors`)
      .set(asAdmin)
      .send({ floorNumber: 1 })
      .expect(409);

    const floors = await supertest(ctx.app)
      .get(`/api/v1/blocks/${block.id}/floors`)
      .set(asAdmin)
      .expect(200);
    expect((floors.body as { meta: { total: number } }).meta.total).toBe(1);

    await supertest(ctx.app).get(`/api/v1/floors/${floor.id}`).set(asAdmin).expect(200);
    await supertest(ctx.app)
      .patch(`/api/v1/floors/${floor.id}`)
      .set(asAdmin)
      .send({ name: "Ground" })
      .expect(200);

    // Capacity counts ride along on block views.
    const blockView = await supertest(ctx.app)
      .get(`/api/v1/blocks/${block.id}`)
      .set(asAdmin)
      .expect(200);
    expect((blockView.body as { data: { floorCount: number } }).data.floorCount).toBe(1);

    // Deactivate floor then block; second deactivation is a 409.
    await supertest(ctx.app).delete(`/api/v1/floors/${floor.id}`).set(asAdmin).expect(200);
    await supertest(ctx.app).delete(`/api/v1/floors/${floor.id}`).set(asAdmin).expect(409);
    await supertest(ctx.app).delete(`/api/v1/blocks/${block.id}`).set(asAdmin).expect(200);
    await supertest(ctx.app).delete(`/api/v1/blocks/${block.id}`).set(asAdmin).expect(409);

    // Students can still read the directory.
    await supertest(ctx.app)
      .get("/api/v1/blocks")
      .set("Authorization", `Bearer ${ctx.studentToken}`)
      .expect(200);
  });
});
