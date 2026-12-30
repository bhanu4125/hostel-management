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

    const token = loginRes.body.data.tokens.accessToken as string;
    const [allocRes, menuRes, feeRes, occRes] = await Promise.all([
      supertest(app).get("/api/v1/allocations").set("Authorization", `Bearer ${token}`),
      supertest(app).get("/api/v1/mess-menus").set("Authorization", `Bearer ${token}`),
      supertest(app).get("/api/v1/fee-invoices").set("Authorization", `Bearer ${token}`),
      supertest(app).get("/api/v1/occupancy").set("Authorization", `Bearer ${token}`),
    ]);
    expect(allocRes.status).toBe(200);
    expect(allocRes.body.data.length).toBeGreaterThan(0);
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.data.length).toBeGreaterThan(0);
    expect(feeRes.status).toBe(200);
    expect(feeRes.body.data.length).toBeGreaterThan(0);
    expect(occRes.status).toBe(200);
    expect(occRes.body.data.blocks.length).toBeGreaterThan(0);
  });
});
