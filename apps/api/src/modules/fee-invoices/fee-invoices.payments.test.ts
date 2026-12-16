import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryMealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { assessLateFine, calculateLateFine, overdueDays } from "./fee-invoices.fines.js";
import { InMemoryFeePaymentsRepository } from "./fee-payments.repository.js";
import { InMemoryFeeInvoicesRepository } from "./fee-invoices.repository.js";
import { FeeInvoicesService } from "./fee-invoices.service.js";

const PASSWORD = "Str0ng!Pass99";

describe("late fine calculator", () => {
  const invoice = { amountMinor: 100_000, dueDate: new Date("2026-12-10T00:00:00Z") }; // ₹1,000

  it("charges ₹50/day capped at 20% of the amount", () => {
    expect(overdueDays(invoice.dueDate, new Date("2026-12-10T23:00:00Z"))).toBe(0);
    expect(calculateLateFine(invoice, new Date("2026-12-11T09:00:00Z"))).toBe(5_000);
    expect(calculateLateFine(invoice, new Date("2026-12-14T09:00:00Z"))).toBe(20_000); // cap hit at 4 days
    expect(calculateLateFine(invoice, new Date("2027-01-01T09:00:00Z"))).toBe(20_000);
  });

  it("never decreases an already-assessed fine", () => {
    const assessed = assessLateFine(
      { ...invoice, lateFineMinor: 15_000 },
      new Date("2026-12-11T09:00:00Z"),
    );
    expect(assessed).toBe(15_000);
  });
});

async function setup() {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryFeeInvoicesRepository();
  const payments = new InMemoryFeePaymentsRepository();
  let now = new Date("2026-12-05T08:00:00.000Z");
  const service = new FeeInvoicesService(
    repository,
    usersRepository,
    new InMemoryMealOptOutsRepository(),
    undefined,
    undefined,
    () => new Date(now.getTime()),
    payments,
  );
  const student = await usersRepository.createUser({
    fullName: "Stu Dent",
    email: "stu@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "STUDENT",
  });
  const accountant = { id: "550e8400-e29b-41d4-a716-446655440001", role: "ACCOUNTANT" };
  const asStudent = { id: student.id, role: "STUDENT" };

  async function makeInvoice(dueDate = "2026-12-10") {
    return service.generateInvoice(accountant, {
      studentId: student.id,
      semester: "2026-Fall",
      months: 1,
      rentMinorPerMonth: 100_000, // ₹1,000 total (₹0 mess override below)
      messMinorPerMonth: 0,
      dueDate: new Date(`${dueDate}T00:00:00Z`),
    });
  }

  return {
    service,
    payments,
    repository,
    student,
    accountant,
    asStudent,
    makeInvoice,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("FeeInvoicesService payments", () => {
  it("records part-payments, transitions status, and rejects overpayment", async () => {
    const ctx = await setup();
    const invoice = await ctx.makeInvoice();

    const part = await ctx.service.recordPayment(ctx.accountant, invoice.id, {
      amountMinor: 40_000,
      method: "UPI",
      reference: "TXN-1",
    });
    expect(part.payment.amountMinor).toBe(40_000);
    expect(part.invoice).toMatchObject({
      status: "PARTIALLY_PAID",
      paidMinor: 40_000,
      balanceMinor: 60_000,
    });

    await expect(
      ctx.service.recordPayment(ctx.accountant, invoice.id, {
        amountMinor: 60_001,
        method: "CASH",
      }),
    ).rejects.toMatchObject({ statusCode: 422 });

    const done = await ctx.service.recordPayment(ctx.accountant, invoice.id, {
      amountMinor: 60_000,
      method: "CARD",
    });
    expect(done.invoice.status).toBe("PAID");
    expect(done.invoice.balanceMinor).toBe(0);

    await expect(
      ctx.service.recordPayment(ctx.accountant, invoice.id, { amountMinor: 1, method: "CASH" }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const history = await ctx.service.listPayments(ctx.asStudent, invoice.id);
    expect(history).toHaveLength(2);
  });

  it("assesses the late fine on a late payment and caps it at 20%", async () => {
    const ctx = await setup();
    const invoice = await ctx.makeInvoice("2026-12-10");
    // Pay 10 days late: fine would be ₹500, capped at ₹200 (20% of ₹1,000).
    ctx.setNow(new Date("2026-12-20T10:00:00.000Z"));
    await expect(
      ctx.service.recordPayment(ctx.accountant, invoice.id, {
        amountMinor: 120_001,
        method: "UPI",
      }),
    ).rejects.toMatchObject({ statusCode: 422 });

    const settled = await ctx.service.recordPayment(ctx.accountant, invoice.id, {
      amountMinor: 120_000,
      method: "UPI",
    });
    expect(settled.invoice.lateFineMinor).toBe(20_000);
    expect(settled.invoice.status).toBe("PAID");
    expect(settled.invoice.balanceMinor).toBe(0);
  });

  it("derives OVERDUE status after the due date and filters by it", async () => {
    const ctx = await setup();
    const invoice = await ctx.makeInvoice("2026-12-10");
    ctx.setNow(new Date("2026-12-12T09:00:00.000Z")); // 2 days overdue → ₹100 fine accrued

    const view = await ctx.service.getInvoice(ctx.asStudent, invoice.id);
    expect(view.effectiveStatus).toBe("OVERDUE");
    expect(view.lateFineMinor).toBe(10_000);
    expect(view.balanceMinor).toBe(110_000);

    const overdueList = await ctx.service.listInvoices(ctx.accountant, {
      page: 1,
      limit: 20,
      status: "OVERDUE",
      sortOrder: "desc",
    });
    expect(overdueList.data.map((i) => i.id)).toEqual([invoice.id]);
    const unpaidList = await ctx.service.listInvoices(ctx.accountant, {
      page: 1,
      limit: 20,
      status: "UNPAID",
      sortOrder: "desc",
    });
    expect(unpaidList.data).toHaveLength(0);
  });

  it("builds a receipt payload with lines, payments, and balances", async () => {
    const ctx = await setup();
    const invoice = await ctx.makeInvoice("2026-12-10");
    await ctx.service.recordPayment(ctx.accountant, invoice.id, {
      amountMinor: 30_000,
      method: "BANK_TRANSFER",
      reference: "NEFT-9",
    });
    ctx.setNow(new Date("2026-12-12T09:00:00.000Z")); // 2 days late → ₹100 fine on receipt

    const receipt = await ctx.service.getReceipt(ctx.asStudent, invoice.id);
    expect(receipt.invoiceNumber).toBe(invoice.invoiceNumber);
    expect(receipt.lines).toEqual([
      { label: "Semester rent", amountMinor: 100_000 },
      { label: "Mess charges", amountMinor: 0 },
      { label: "Mess-cut rebate", amountMinor: 0 },
      { label: "Late fee", amountMinor: 10_000 },
    ]);
    expect(receipt.payments).toHaveLength(1);
    expect(receipt.payments[0]).toMatchObject({
      amountMinor: 30_000,
      method: "BANK_TRANSFER",
      reference: "NEFT-9",
    });
    expect(receipt.totalMinor).toBe(110_000);
    expect(receipt.balanceMinor).toBe(80_000);
    expect(receipt.status).toBe("OVERDUE");
  });

  it("refuses payments on cancelled invoices and other students' receipts", async () => {
    const ctx = await setup();
    const invoice = await ctx.makeInvoice();
    const other = await ctx.service.listInvoices(ctx.accountant, {
      page: 1,
      limit: 1,
      sortOrder: "asc",
    });
    expect(other.data).toHaveLength(1);

    await ctx.service.cancelInvoice(ctx.accountant, invoice.id);
    await expect(
      ctx.service.recordPayment(ctx.accountant, invoice.id, { amountMinor: 1, method: "CASH" }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const stranger = { id: "550e8400-e29b-41d4-a716-446655440099", role: "STUDENT" };
    await expect(ctx.service.getReceipt(stranger, invoice.id)).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
