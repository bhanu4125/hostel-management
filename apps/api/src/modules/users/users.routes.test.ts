import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import { InMemoryUsersRepository } from "./users.repository.js";
import { createUsersRouter } from "./users.routes.js";
import { UsersService } from "./users.service.js";

const SECRET = "users-routes-secret-at-least-32-chars";
const PASSWORD = "Str0ng!Pass99";

/**
 * The auth and users in-memory adapters are separate stores (in production
 * both are the same Prisma `users` table). Seed the admin into both so
 * `authenticate` (auth store) can verify the token the users routes trust.
 */
async function buildTestApp() {
  const authRepository = new InMemoryAuthRepository();
  const usersRepository = new InMemoryUsersRepository();
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const passwordHash = hashPassword(PASSWORD);
  await usersRepository.createUser({
    fullName: "Root Admin",
    email: "admin@example.com",
    passwordHash,
    phone: null,
    gender: "OTHER",
    role: "ADMIN",
  });
  await authRepository.createUser({
    email: "admin@example.com",
    fullName: "Root Admin",
    passwordHash,
    phone: null,
    role: "ADMIN",
  });

  const app = createApp({
    usersRouter: createUsersRouter(
      usersServiceOf(usersRepository),
      authenticate(SECRET, authRepository),
    ),
  });
  return { app, authService };
}

function usersServiceOf(repository: InMemoryUsersRepository): UsersService {
  return new UsersService(repository);
}

async function adminToken(authService: AuthService): Promise<string> {
  const result = await authService.login({
    email: "admin@example.com",
    password: PASSWORD,
  });
  if (!("tokens" in result)) throw new Error("expected a token session");
  return result.tokens.accessToken;
}

describe("users routes", () => {
  it("requires authentication (401) and the users:read permission (403)", async () => {
    const { app, authService } = await buildTestApp();
    await supertest(app).get("/api/v1/users").expect(401);

    const student = await authService.register({
      fullName: "Stu Dent",
      email: "stu@example.com",
      password: PASSWORD,
    });
    const response = await supertest(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${student.tokens.accessToken}`)
      .expect(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("lets an admin provision staff, list with filters, assign roles and toggle status", async () => {
    const { app, authService } = await buildTestApp();
    const token = await adminToken(authService);

    const created = await supertest(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fullName: "Wanda Warden",
        email: "warden@example.com",
        password: PASSWORD,
        gender: "FEMALE",
        role: "WARDEN",
      })
      .expect(201);
    expect(created.body.data.role).toBe("WARDEN");
    const wardenId = created.body.data.id as string;

    const list = await supertest(app)
      .get("/api/v1/users?role=WARDEN")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);

    const reassigned = await supertest(app)
      .patch(`/api/v1/users/${wardenId}/role`)
      .set("Authorization", `Bearer ${token}`)
      .send({ role: "CARETAKER" })
      .expect(200);
    expect(reassigned.body.data.role).toBe("CARETAKER");

    const deactivated = await supertest(app)
      .patch(`/api/v1/users/${wardenId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({ isActive: false })
      .expect(200);
    expect(deactivated.body.success).toBe(true);

    const inactiveList = await supertest(app)
      .get("/api/v1/users?isActive=false")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(inactiveList.body.data.map((user: { id: string }) => user.id)).toContain(wardenId);
  });

  it("lets a signed-in user update their own profile without special permissions", async () => {
    // Stub authenticate: the auth and users in-memory stores are separate
    // (production shares one table), so inject the identity directly.
    const usersRepository = new InMemoryUsersRepository();
    const student = await usersRepository.createUser({
      fullName: "Stu Dent",
      email: "stu@example.com",
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });
    const app = createApp({
      usersRouter: createUsersRouter(new UsersService(usersRepository), (req, _res, next) => {
        req.user = {
          id: student.id,
          email: student.email,
          fullName: student.fullName,
          role: student.role,
        };
        next();
      }),
    });

    const response = await supertest(app)
      .patch("/api/v1/users/me")
      .send({ fullName: "Stuart Dent", phone: "+91 90000-00000" })
      .expect(200);
    expect(response.body.data.fullName).toBe("Stuart Dent");
    expect(response.body.data.phone).toBe("+91 90000-00000");
    expect(response.body.data.passwordHash).toBeUndefined();
  });

  it("validates create payloads and unknown ids", async () => {
    const { app, authService } = await buildTestApp();
    const token = await adminToken(authService);

    const invalid = await supertest(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${token}`)
      .send({ fullName: "X", email: "nope", password: "weak", role: "WARDEN" })
      .expect(422);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");

    const missing = await supertest(app)
      .get("/api/v1/users/550e8400-e29b-41d4-a716-446655440000")
      .set("Authorization", `Bearer ${token}`)
      .expect(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");
  });
});
