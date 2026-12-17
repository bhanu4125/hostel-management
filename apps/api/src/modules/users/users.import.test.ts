import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { parseCsv, parseCsvRows } from "../exports/csv.js";
import { InMemoryUsersRepository } from "./users.repository.js";
import { createUsersRouter } from "./users.routes.js";
import { UsersService } from "./users.service.js";

describe("parseCsv", () => {
  it("handles quoted commas, escaped quotes and embedded newlines", () => {
    const rows = parseCsv('a,b\r\n"x,y","say ""hi"""\r\n"line1\nline2",z\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x,y", 'say "hi"'],
      ["line1\nline2", "z"],
    ]);
  });

  it("maps header aliases and skips blank lines", () => {
    const records = parseCsvRows("Name,Email,Role\r\nStu Dent,stu@example.com,STUDENT\r\n\r\n");
    expect(records).toEqual([{ fullName: "Stu Dent", email: "stu@example.com", role: "STUDENT" }]);
  });

  it("throws on unterminated quotes", () => {
    expect(() => parseCsv('"open')).toThrow(/Unterminated/);
  });
});

describe("UsersService.importUsers", () => {
  it("creates valid rows, reports bad ones, and continues the batch", async () => {
    const repository = new InMemoryUsersRepository();
    const service = new UsersService(repository);
    await service.createUser({
      fullName: "Existing User",
      email: "taken@example.com",
      password: "Str0ng!Pass99",
      gender: "OTHER",
      role: "STUDENT",
    });

    const result = await service.importUsers([
      { fullName: "New One", email: "one@example.com", role: "STUDENT", password: "Str0ng!Pass99" },
      { fullName: "No Role", email: "two@example.com", password: "Str0ng!Pass99" },
      { fullName: "Dupe", email: "taken@example.com", role: "STUDENT", password: "Str0ng!Pass99" },
      { fullName: "Bad Email", email: "not-an-email", role: "STUDENT", password: "Str0ng!Pass99" },
      {
        fullName: "Bad Role",
        email: "three@example.com",
        role: "SUPERUSER",
        password: "Str0ng!Pass99",
      },
    ]);

    expect(result.total).toBe(5);
    expect(result.created.map((u) => u.email)).toEqual(["one@example.com", "two@example.com"]);
    expect(result.created[1]?.role).toBe("STUDENT"); // defaulted
    expect(result.failed).toHaveLength(3);
    expect(result.failed.map((f) => f.row)).toEqual([4, 5, 6]);
    expect(result.failed[0]?.errors.join(" ")).toMatch(/already exists/);
  });

  it("rejects imports over the row cap", async () => {
    const service = new UsersService(new InMemoryUsersRepository());
    const rows = Array.from({ length: 1001 }, (_, i) => ({
      fullName: `User ${i}`,
      email: `u${i}@example.com`,
      role: "STUDENT",
      password: "Str0ng!Pass99",
    }));
    await expect(service.importUsers(rows)).rejects.toMatchObject({ statusCode: 422 });
  });
});

describe("POST /users/import", () => {
  it("imports a CSV upload for admins and rejects malformed CSV / students", async () => {
    const sharedUsers = new Map<string, UserRecord>();
    const authRepository = new InMemoryAuthRepository(sharedUsers);
    const usersRepository = new InMemoryUsersRepository(sharedUsers);
    const authService = new AuthService(authRepository, {
      jwtSecret: "users-import-secret-at-least-32ch",
      accessExpiresIn: "15m",
      refreshExpiresInDays: 30,
    });
    const auth = authenticate("users-import-secret-at-least-32ch", authRepository);
    const app = createApp({
      authRouter: createAuthRouter(authService, auth),
      usersRouter: createUsersRouter(new UsersService(usersRepository), auth),
    });

    await usersRepository.createUser({
      fullName: "Admin One",
      email: "admin@example.com",
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role: "ADMIN",
    });
    const adminLogin = await authService.login({
      email: "admin@example.com",
      password: "Str0ng!Pass99",
    });
    if (!("tokens" in adminLogin)) throw new Error("expected admin session");
    const adminToken = adminLogin.tokens.accessToken;

    const csv = [
      "fullName,email,phone,gender,role,password",
      "Stu Dent,stu@example.com,9876543210,OTHER,STUDENT,Str0ng!Pass99",
      "Tech One,tech@example.com,,OTHER,CARETAKER,Str0ng!Pass99",
      "Broken Row,broken,out,,STUDENT,weak",
    ].join("\n");

    const response = await supertest(app)
      .post("/api/v1/users/import")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", Buffer.from(csv), { filename: "users.csv", contentType: "text/csv" })
      .expect(200);
    const report = (
      response.body as {
        data: {
          total: number;
          created: Array<{ email: string }>;
          failed: Array<{ row: number }>;
        };
      }
    ).data;
    expect(report.total).toBe(3);
    expect(report.created.map((u) => u.email)).toEqual(["stu@example.com", "tech@example.com"]);
    expect(report.failed.map((f) => f.row)).toEqual([4]);

    // The imported student can actually sign in with the CSV password.
    const login = await authService.login({ email: "stu@example.com", password: "Str0ng!Pass99" });
    expect("tokens" in login).toBe(true);

    // Students cannot import (no users:create).
    if (!("tokens" in login)) throw new Error("expected student session");
    await supertest(app)
      .post("/api/v1/users/import")
      .set("Authorization", `Bearer ${login.tokens.accessToken}`)
      .attach("file", Buffer.from(csv), { filename: "users.csv", contentType: "text/csv" })
      .expect(403);

    // Malformed CSV is a validation error, not a 500.
    await supertest(app)
      .post("/api/v1/users/import")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", Buffer.from('"unterminated'), {
        filename: "bad.csv",
        contentType: "text/csv",
      })
      .expect(422);
  });
});
