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
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { ExportsService } from "./exports.service.js";
import { createExportsRouter } from "./exports.routes.js";

const SECRET = "exports-routes-secret-at-least-32ch";

describe("exports routes", () => {
  it("serves CSV downloads to permitted roles and 401/403s otherwise", async () => {
    const sharedUsers = new Map<string, UserRecord>();
    const authRepository = new InMemoryAuthRepository(sharedUsers);
    const usersRepository = new InMemoryUsersRepository(sharedUsers);
    const authService = new AuthService(authRepository, {
      jwtSecret: SECRET,
      accessExpiresIn: "15m",
      refreshExpiresInDays: 30,
    });
    const auth = authenticate(SECRET, authRepository);
    const app = createApp({
      authRouter: createAuthRouter(authService, auth),
      exportsRouter: createExportsRouter(
        new ExportsService(usersRepository, new InMemoryComplaintsRepository()),
        auth,
      ),
    });

    const registered = await authService.register({
      fullName: "Stu Dent",
      email: "stu@example.com",
      password: "Str0ng!Pass99",
    });
    const studentToken = registered.tokens.accessToken;

    await supertest(app).get("/api/v1/exports/users").expect(401);

    // Students lack users:read — the export is forbidden, not empty.
    await supertest(app)
      .get("/api/v1/exports/users")
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(403);

    // A warden account (seeded directly into the shared users store) can
    // download the users export.
    await usersRepository.createUser({
      fullName: "Warden One",
      email: "warden@example.com",
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role: "WARDEN",
    });
    const wardenLogin = await authService.login({
      email: "warden@example.com",
      password: "Str0ng!Pass99",
    });
    if (!("tokens" in wardenLogin)) throw new Error("expected warden session");
    const usersExport = await supertest(app)
      .get("/api/v1/exports/users")
      .set("Authorization", `Bearer ${wardenLogin.tokens.accessToken}`)
      .expect(200);
    expect(usersExport.headers["content-disposition"]).toContain("users-export.csv");
    expect(usersExport.text).toContain("warden@example.com");
    expect(usersExport.text).not.toContain("passwordHash");

    // Students DO hold complaints:read, so their complaints export works.
    const complaintsExport = await supertest(app)
      .get("/api/v1/exports/complaints?status=OPEN")
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(200);
    expect(complaintsExport.headers["content-type"]).toContain("text/csv");
    expect(complaintsExport.headers["content-disposition"]).toContain("complaints-export.csv");
    expect(complaintsExport.text).toContain("id,studentId,category");

    // Invalid filter values are validation errors, not silent ignores.
    await supertest(app)
      .get("/api/v1/exports/complaints?status=BOGUS")
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(422);
  });
});
