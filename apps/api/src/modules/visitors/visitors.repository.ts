import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  CreateVisitorInput,
  VisitorListQuery,
  VisitorListResult,
  VisitorRecord,
} from "./visitors.types.js";

/** Persistence port for the visitor log. */
export interface VisitorsRepository {
  create(
    input: CreateVisitorInput & { idProofNumberMasked: string | null },
  ): Promise<VisitorRecord>;
  findById(id: string): Promise<VisitorRecord | null>;
  list(query: VisitorListQuery): Promise<VisitorListResult>;
  update(id: string, patch: Partial<VisitorRecord>): Promise<VisitorRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryVisitorsRepository implements VisitorsRepository {
  constructor(private readonly visitors: Map<string, VisitorRecord> = new Map()) {}

  async create(
    input: CreateVisitorInput & { idProofNumberMasked: string | null },
  ): Promise<VisitorRecord> {
    const now = new Date();
    const record: VisitorRecord = {
      id: randomUUID(),
      hostId: input.hostId,
      visitorName: input.visitorName,
      phone: input.phone,
      purpose: input.purpose,
      expectedAt: input.expectedAt,
      idProofType: input.idProofType,
      idProofNumberMasked: input.idProofNumberMasked,
      status: "EXPECTED",
      checkedInAt: null,
      checkedOutAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.visitors.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<VisitorRecord | null> {
    const visitor = this.visitors.get(id);
    return visitor ? { ...visitor } : null;
  }

  async list(query: VisitorListQuery): Promise<VisitorListResult> {
    let rows = [...this.visitors.values()];
    if (query.hostId) rows = rows.filter((v) => v.hostId === query.hostId);
    if (query.status) rows = rows.filter((v) => v.status === query.status);
    if (query.from)
      rows = rows.filter((v) => (v.expectedAt ?? v.createdAt).getTime() >= query.from!.getTime());
    if (query.to)
      rows = rows.filter((v) => (v.expectedAt ?? v.createdAt).getTime() <= query.to!.getTime());
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      visitors: paginate(rows, query.page, query.limit).map((v) => ({ ...v })),
      total: rows.length,
    };
  }

  async update(id: string, patch: Partial<VisitorRecord>): Promise<VisitorRecord | null> {
    const visitor = this.visitors.get(id);
    if (!visitor) return null;
    Object.assign(visitor, patch, { id: visitor.id, createdAt: visitor.createdAt });
    visitor.updatedAt = new Date();
    return { ...visitor };
  }

  async deleteById(id: string): Promise<boolean> {
    return this.visitors.delete(id);
  }
}

type PrismaVisitorRow = Omit<VisitorRecord, "idProofType"> & { idProofType: string | null };

function toRecord(row: PrismaVisitorRow): VisitorRecord {
  return { ...row, idProofType: row.idProofType as VisitorRecord["idProofType"] };
}

export class PrismaVisitorsRepository implements VisitorsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(
    input: CreateVisitorInput & { idProofNumberMasked: string | null },
  ): Promise<VisitorRecord> {
    const row = await this.prisma.visitor.create({
      data: {
        hostId: input.hostId,
        visitorName: input.visitorName,
        phone: input.phone,
        purpose: input.purpose,
        expectedAt: input.expectedAt,
        idProofType: input.idProofType,
        idProofNumberMasked: input.idProofNumberMasked,
      },
    });
    return toRecord(row as unknown as PrismaVisitorRow);
  }

  async findById(id: string): Promise<VisitorRecord | null> {
    const row = await this.prisma.visitor.findUnique({ where: { id } });
    return row ? toRecord(row as unknown as PrismaVisitorRow) : null;
  }

  async list(query: VisitorListQuery): Promise<VisitorListResult> {
    const where: Prisma.VisitorWhereInput = {};
    if (query.hostId) where.hostId = query.hostId;
    if (query.status) where.status = query.status;
    if (query.from || query.to) {
      where.expectedAt = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }
    const [visitors, total] = await this.prisma.$transaction([
      this.prisma.visitor.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.visitor.count({ where }),
    ]);
    return { visitors: visitors.map((v) => toRecord(v as unknown as PrismaVisitorRow)), total };
  }

  async update(id: string, patch: Partial<VisitorRecord>): Promise<VisitorRecord | null> {
    const existing = await this.prisma.visitor.findUnique({ where: { id } });
    if (!existing) return null;
    const data: Prisma.VisitorUncheckedUpdateInput = {};
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.checkedInAt !== undefined) data.checkedInAt = patch.checkedInAt;
    if (patch.checkedOutAt !== undefined) data.checkedOutAt = patch.checkedOutAt;
    if (patch.idProofType !== undefined) data.idProofType = patch.idProofType;
    if (patch.idProofNumberMasked !== undefined) {
      data.idProofNumberMasked = patch.idProofNumberMasked;
    }
    if (patch.visitorName !== undefined) data.visitorName = patch.visitorName;
    if (patch.phone !== undefined) data.phone = patch.phone;
    if (patch.purpose !== undefined) data.purpose = patch.purpose;
    if (patch.expectedAt !== undefined) data.expectedAt = patch.expectedAt;
    const row = await this.prisma.visitor.update({ where: { id }, data });
    return toRecord(row as unknown as PrismaVisitorRow);
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.prisma.visitor.deleteMany({ where: { id } });
    return result.count > 0;
  }
}
