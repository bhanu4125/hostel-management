import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { PaymentMethod, PaymentRecord } from "./fee-invoices.types.js";

/** Persistence port for fee payments against an invoice. */
export interface FeePaymentsRepository {
  create(input: {
    invoiceId: string;
    studentId: string;
    amountMinor: number;
    method: PaymentMethod;
    reference: string | null;
    paidAt: Date;
    recordedById: string;
  }): Promise<PaymentRecord>;
  listByInvoice(invoiceId: string): Promise<PaymentRecord[]>;
}

export class InMemoryFeePaymentsRepository implements FeePaymentsRepository {
  constructor(private readonly payments: Map<string, PaymentRecord> = new Map()) {}

  async create(input: {
    invoiceId: string;
    studentId: string;
    amountMinor: number;
    method: PaymentMethod;
    reference: string | null;
    paidAt: Date;
    recordedById: string;
  }): Promise<PaymentRecord> {
    const record: PaymentRecord = {
      id: randomUUID(),
      ...input,
      createdAt: new Date(),
    };
    this.payments.set(record.id, record);
    return { ...record };
  }

  async listByInvoice(invoiceId: string): Promise<PaymentRecord[]> {
    return [...this.payments.values()]
      .filter((p) => p.invoiceId === invoiceId)
      .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime())
      .map((p) => ({ ...p }));
  }
}

export class PrismaFeePaymentsRepository implements FeePaymentsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: {
    invoiceId: string;
    studentId: string;
    amountMinor: number;
    method: PaymentMethod;
    reference: string | null;
    paidAt: Date;
    recordedById: string;
  }): Promise<PaymentRecord> {
    const row = await this.prisma.feePayment.create({
      data: {
        invoiceId: input.invoiceId,
        studentId: input.studentId,
        amountMinor: input.amountMinor,
        method: input.method,
        reference: input.reference,
        paidAt: input.paidAt,
        recordedById: input.recordedById,
      },
    });
    return { ...row, method: row.method as PaymentMethod };
  }

  async listByInvoice(invoiceId: string): Promise<PaymentRecord[]> {
    const rows = await this.prisma.feePayment.findMany({
      where: { invoiceId },
      orderBy: { paidAt: "asc" },
    });
    return rows.map((row) => ({ ...row, method: row.method as PaymentMethod }));
  }
}
