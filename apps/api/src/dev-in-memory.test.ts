import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createInMemoryApp } from "./dev-in-memory.js";
import { SEED_PASSWORD } from "../prisma/seed-plan.js";

describe("createInMemoryApp", () => {
  it("allows seeded demo login and public student registration", async () => {
    const app = await createInMemoryApp();

    const loginRes = await supertest(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@seed.local", password: SEED_PASSWORD });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe("ADMIN");

    const regRes = await supertest(app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "New Student",
        email: "new.student@example.com",
        password: "StrongPassword1!",
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe("STUDENT");
  });
});
