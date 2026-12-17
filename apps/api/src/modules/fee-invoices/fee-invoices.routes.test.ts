import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { InMemoryMealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryFeeInvoicesRepository } from "./fee-invoices.repository.js";
import { InMemoryFeePaymentsRepository } from "./fee-payments.repository.js";
import { createFeeInvoicesRouter } from "./fee-invoices.routes.js";
import { FeeInvoicesService } from "./fee-invoices.service.js";

const SECRET = "fee-invoices-routes-secret-32chars";

async function setup() {
  const sharedUsers = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(sharedUsers);
  const usersRepository = new InMemoryUsersRepository(sharedUsers);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const allocations = {
    list: async () => ({ allocations: [], total: 0 }),
  } as unknown as AllocationsRepository;
  const service = new FeeInvoicesService(
    new InMemoryFeeInvoicesRepository(),
    usersRepository,
    new InMemoryMealOptOutsRepository(),
    allocations,
    new AuditService(new InMemoryAuditRepository()),
    () => new Date("2026-12-15T08:00:00.000Z"),
    new InMemoryFeePaymentsRepository(),
  );
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    feeInvoicesRouter: createFeeInvoicesRouter(service, auth),
  });

  async function makeUser(email: string, role: "STUDENT" | "ACCOUNTANT" | "ADMIN") {
    const user = await usersRepository.createUser({
      fullName: email,
      email,
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role,
    });
    const login = await authService.login({ email, password: "Str0ng!Pass99" });
    if (!("tokens" in login)) throw new Error(`expected session for ${email}`);
    return { user, token: login.tokens.accessToken };
  }

  return {
    app,
    student: await makeUser("stu@example.com", "STUDENT"),
    other: await makeUser("other@example.com", "STUDENT"),
    accountant: await makeUser("accounts@example.com", "ACCOUNTANT"),
    admin: await makeUser("admin@example.com", "ADMIN"),
  };
}

describe("fee invoice routes", () => {
  it("generates, reads (scoped), pays, receipts and cancels invoices over HTTP", async () => {
    const ctx = await setup();
    const asAccountant = { Authorization: `Bearer ${ctx.accountant.token}` };

    await supertest(ctx.app).get("/api/v1/fee-invoices").expect(401);
    // Students cannot generate invoices.
    await supertest(ctx.app)
      .post("/api/v1/fee-invoices")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .send({
        studentId: ctx.student.user.id,
        semester: "2026-Fall",
        months: 1,
        rentMinorPerMonth: 50_000,
        dueDate: "2027-01-15",
      })
      .expect(403);

    const generated = await supertest(ctx.app)
      .post("/api/v1/fee-invoices")
      .set(asAccountant)
      .send({
        studentId: ctx.student.user.id,
        semester: "2026-Fall",
        months: 1,
        rentMinorPerMonth: 50_000,
        dueDate: "2027-01-15",
      })
      .expect(201);
    const invoice = (generated.body as { data: { id: string; amountMinor: number } }).data;
    expect(invoice.amountMinor).toBeGreaterThan(0);

    // Duplicate semester invoice for the same student → 409.
    await supertest(ctx.app)
      .post("/api/v1/fee-invoices")
      .set(asAccountant)
      .send({
        studentId: ctx.student.user.id,
        semester: "2026-Fall",
        months: 1,
        rentMinorPerMonth: 50_000,
        dueDate: "2027-01-15",
      })
      .expect(409);

    // Owner reads it; another student does not (scoped reads).
    await supertest(ctx.app)
      .get(`/api/v1/fee-invoices/${invoice.id}`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    await supertest(ctx.app)
      .get(`/api/v1/fee-invoices/${invoice.id}`)
      .set("Authorization", `Bearer ${ctx.other.token}`)
      .expect(403);

    const ownList = await supertest(ctx.app)
      .get("/api/v1/fee-invoices")
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    expect((ownList.body as { meta: { total: number } }).meta.total).toBe(1);

    // Record a partial payment, list payments, fetch the receipt view.
    await supertest(ctx.app)
      .post(`/api/v1/fee-invoices/${invoice.id}/payments`)
      .set(asAccountant)
      .send({ amountMinor: 10_000, method: "UPI", reference: "UTR-1" })
      .expect(201);

    const payments = await supertest(ctx.app)
      .get(`/api/v1/fee-invoices/${invoice.id}/payments`)
      .set(asAccountant)
      .expect(200);
    expect((payments.body as { data: unknown[] }).data).toHaveLength(1);

    const receipt = await supertest(ctx.app)
      .get(`/api/v1/fee-invoices/${invoice.id}/receipt`)
      .set(asAccountant)
      .expect(200);
    expect((receipt.body as { data: { balanceMinor: number } }).data.balanceMinor).toBe(
      invoice.amountMinor - 10_000,
    );

    // Students cannot record payments.
    await supertest(ctx.app)
      .post(`/api/v1/fee-invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .send({ amountMinor: 1, method: "CASH" })
      .expect(403);

    // Admin cancels; a second cancel is a 409.
    await supertest(ctx.app)
      .post(`/api/v1/fee-invoices/${invoice.id}/cancel`)
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .send({})
      .expect(200);
    await supertest(ctx.app)
      .post(`/api/v1/fee-invoices/${invoice.id}/cancel`)
      .set("Authorization", `Bearer ${ctx.admin.token}`)
      .send({})
      .expect(409);
  });
});
