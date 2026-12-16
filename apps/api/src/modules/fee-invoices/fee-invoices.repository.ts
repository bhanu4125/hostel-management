import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  CreateFeeInvoiceInput,
  FeeInvoiceListQuery,
  FeeInvoiceListResult,
  FeeInvoiceRecord,
} from "./fee-invoices.types.js";

/**
 * Persistence port for fee invoices. Money is stored twice by design: the
 * legacy Decimal columns mirror `amountMinor`/`paidMinor` for reporting,
 * while the integer minor fields are the service-level source of truth.
 */
export interface FeeInvoicesRepository {
  create(input: CreateFeeInvoiceInput): Promise<FeeInvoiceRecord>;
  findById(id: string): Promise<FeeInvoiceRecord | null>;
  findByInvoiceNumber(invoiceNumber: string): Promise<FeeInvoiceRecord | null>;
  findByStudentSemester(studentId: string, semester: string): Promise<FeeInvoiceRecord | null>;
  countByStudentSemester(studentId: string, semester: string): Promise<number>;
  list(query: FeeInvoiceListQuery): Promise<FeeInvoiceListResult>;
  update(id: string, patch: Partial<FeeInvoiceRecord>): Promise<FeeInvoiceRecord | null>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

function minorToDecimal(minor: number): Prisma.Decimal {
  return new Prisma.Decimal(minor).dividedBy(100);
}

function decimalToMinor(value: Prisma.Decimal | number): number {
  return Math.round(Number(value) * 100);
}

export class InMemoryFeeInvoicesRepository implements FeeInvoicesRepository {
  constructor(private readonly invoices: Map<string, FeeInvoiceRecord> = new Map()) {}

  async create(input: CreateFeeInvoiceInput): Promise<FeeInvoiceRecord> {
    const now = new Date();
    const record: FeeInvoiceRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      issuedById: input.issuedById,
      invoiceNumber: input.invoiceNumber,
      semester: input.semester,
      description: input.description,
      rentMinor: input.rentMinor,
      messMinor: input.messMinor,
      rebateMinor: input.rebateMinor,
      lateFineMinor: 0,
      amountMinor: input.rentMinor + input.messMinor - input.rebateMinor,
      paidMinor: 0,
      dueDate: input.dueDate,
      status: "UNPAID",
      createdAt: now,
      updatedAt: now,
    };
    this.invoices.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<FeeInvoiceRecord | null> {
    const invoice = this.invoices.get(id);
    return invoice ? { ...invoice } : null;
  }

  async findByInvoiceNumber(invoiceNumber: string): Promise<FeeInvoiceRecord | null> {
    for (const invoice of this.invoices.values()) {
      if (invoice.invoiceNumber === invoiceNumber) return { ...invoice };
    }
    return null;
  }

  async findByStudentSemester(
    studentId: string,
    semester: string,
  ): Promise<FeeInvoiceRecord | null> {
    for (const invoice of this.invoices.values()) {
      if (invoice.studentId === studentId && invoice.semester === semester) {
        return { ...invoice };
      }
    }
    return null;
  }

  async countByStudentSemester(studentId: string, semester: string): Promise<number> {
    return [...this.invoices.values()].filter(
      (i) => i.studentId === studentId && i.semester === semester,
    ).length;
  }

  async list(query: FeeInvoiceListQuery): Promise<FeeInvoiceListResult> {
    let rows = [...this.invoices.values()];
    if (query.studentId) rows = rows.filter((i) => i.studentId === query.studentId);
    if (query.status) rows = rows.filter((i) => i.status === query.status);
    if (query.semester) rows = rows.filter((i) => i.semester === query.semester);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      invoices: paginate(rows, query.page, query.limit).map((i) => ({ ...i })),
      total: rows.length,
    };
  }

  async update(id: string, patch: Partial<FeeInvoiceRecord>): Promise<FeeInvoiceRecord | null> {
    const invoice = this.invoices.get(id);
    if (!invoice) return null;
    Object.assign(invoice, patch, { id: invoice.id, createdAt: invoice.createdAt });
    invoice.updatedAt = new Date();
    return { ...invoice };
  }
}

type PrismaInvoiceRow = {
  id: string;
  studentId: string;
  issuedById: string | null;
  invoiceNumber: string;
  semester: string | null;
  description: string | null;
  rentMinor: number;
  messMinor: number;
  rebateMinor: number;
  lateFineMinor: number;
  amount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  dueDate: Date;
  status: FeeInvoiceRecord["status"];
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: PrismaInvoiceRow): FeeInvoiceRecord {
  return {
    id: row.id,
    studentId: row.studentId,
    issuedById: row.issuedById,
    invoiceNumber: row.invoiceNumber,
    semester: row.semester,
    description: row.description,
    rentMinor: row.rentMinor,
    messMinor: row.messMinor,
    rebateMinor: row.rebateMinor,
    lateFineMinor: row.lateFineMinor,
    amountMinor: row.rentMinor + row.messMinor - row.rebateMinor,
    paidMinor: decimalToMinor(row.paidAmount),
    dueDate: row.dueDate,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaFeeInvoicesRepository implements FeeInvoicesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateFeeInvoiceInput): Promise<FeeInvoiceRecord> {
    const amountMinor = input.rentMinor + input.messMinor - input.rebateMinor;
    const row = await this.prisma.feeInvoice.create({
      data: {
        studentId: input.studentId,
        issuedById: input.issuedById,
        invoiceNumber: input.invoiceNumber,
        semester: input.semester,
        description: input.description,
        rentMinor: input.rentMinor,
        messMinor: input.messMinor,
        rebateMinor: input.rebateMinor,
        amount: minorToDecimal(amountMinor),
        dueDate: input.dueDate,
      },
    });
    return toRecord(row as unknown as PrismaInvoiceRow);
  }

  async findById(id: string): Promise<FeeInvoiceRecord | null> {
    const row = await this.prisma.feeInvoice.findUnique({ where: { id } });
    return row ? toRecord(row as unknown as PrismaInvoiceRow) : null;
  }

  async findByInvoiceNumber(invoiceNumber: string): Promise<FeeInvoiceRecord | null> {
    const row = await this.prisma.feeInvoice.findUnique({ where: { invoiceNumber } });
    return row ? toRecord(row as unknown as PrismaInvoiceRow) : null;
  }

  async findByStudentSemester(
    studentId: string,
    semester: string,
  ): Promise<FeeInvoiceRecord | null> {
    const row = await this.prisma.feeInvoice.findFirst({
      where: { studentId, semester },
    });
    return row ? toRecord(row as unknown as PrismaInvoiceRow) : null;
  }

  async countByStudentSemester(studentId: string, semester: string): Promise<number> {
    return this.prisma.feeInvoice.count({ where: { studentId, semester } });
  }

  async list(query: FeeInvoiceListQuery): Promise<FeeInvoiceListResult> {
    const where: Prisma.FeeInvoiceWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    if (query.status) where.status = query.status;
    if (query.semester) where.semester = query.semester;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.feeInvoice.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.feeInvoice.count({ where }),
    ]);
    return { invoices: rows.map((r) => toRecord(r as unknown as PrismaInvoiceRow)), total };
  }

  async update(id: string, patch: Partial<FeeInvoiceRecord>): Promise<FeeInvoiceRecord | null> {
    const existing = await this.prisma.feeInvoice.findUnique({ where: { id } });
    if (!existing) return null;
    const data: Prisma.FeeInvoiceUncheckedUpdateInput = {};
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.description !== undefined) data.description = patch.description;
    if (patch.dueDate !== undefined) data.dueDate = patch.dueDate;
    if (patch.lateFineMinor !== undefined) data.lateFineMinor = patch.lateFineMinor;
    if (patch.paidMinor !== undefined) data.paidAmount = minorToDecimal(patch.paidMinor);
    const row = await this.prisma.feeInvoice.update({ where: { id }, data });
    return toRecord(row as unknown as PrismaInvoiceRow);
  }
}
