import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  CreateGatePassInput,
  GatePassListQuery,
  GatePassListResult,
  GatePassRecord,
} from "./gatepasses.types.js";

/**
 * Persistence port for gate passes. `update` is the transition seam used by
 * approval (PR #29), QR check-out/check-in (PR #30) and curfew handling
 * (PR #31) — services own the state machine, adapters only persist.
 */
export interface GatePassesRepository {
  create(input: CreateGatePassInput): Promise<GatePassRecord>;
  findById(id: string): Promise<GatePassRecord | null>;
  findByStudent(studentId: string): Promise<GatePassRecord[]>;
  list(query: GatePassListQuery): Promise<GatePassListResult>;
  update(id: string, patch: Partial<GatePassRecord>): Promise<GatePassRecord | null>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryGatePassesRepository implements GatePassesRepository {
  constructor(private readonly passes: Map<string, GatePassRecord> = new Map()) {}

  async create(input: CreateGatePassInput): Promise<GatePassRecord> {
    const now = new Date();
    const pass: GatePassRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      type: input.type,
      reason: input.reason,
      destination: input.destination,
      exitAt: input.exitAt,
      expectedReturnAt: input.expectedReturnAt,
      actualReturnAt: null,
      status: "PENDING",
      approvedById: null,
      approvedAt: null,
      approvalRemarks: null,
      rejectionReason: null,
      checkedOutAt: null,
      checkedOutById: null,
      checkedInById: null,
      createdAt: now,
      updatedAt: now,
    };
    this.passes.set(pass.id, pass);
    return { ...pass };
  }

  async findById(id: string): Promise<GatePassRecord | null> {
    const pass = this.passes.get(id);
    return pass ? { ...pass } : null;
  }

  async findByStudent(studentId: string): Promise<GatePassRecord[]> {
    return [...this.passes.values()]
      .filter((p) => p.studentId === studentId)
      .map((p) => ({ ...p }));
  }

  async list(query: GatePassListQuery): Promise<GatePassListResult> {
    let rows = [...this.passes.values()];
    if (query.studentId) rows = rows.filter((p) => p.studentId === query.studentId);
    if (query.status) rows = rows.filter((p) => p.status === query.status);
    if (query.type) rows = rows.filter((p) => p.type === query.type);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      passes: paginate(rows, query.page, query.limit).map((p) => ({ ...p })),
      total: rows.length,
    };
  }

  async update(id: string, patch: Partial<GatePassRecord>): Promise<GatePassRecord | null> {
    const pass = this.passes.get(id);
    if (!pass) return null;
    Object.assign(pass, patch, { id: pass.id, createdAt: pass.createdAt });
    pass.updatedAt = new Date();
    return { ...pass };
  }
}

type PrismaGatePassRow = {
  id: string;
  studentId: string;
  type: GatePassRecord["type"];
  reason: string;
  destination: string | null;
  exitAt: Date;
  expectedReturnAt: Date;
  actualReturnAt: Date | null;
  status: GatePassRecord["status"];
  approvedById: string | null;
  approvedAt: Date | null;
  approvalRemarks?: string | null;
  rejectionReason: string | null;
  checkedOutAt?: Date | null;
  checkedOutById?: string | null;
  checkedInById?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: PrismaGatePassRow): GatePassRecord {
  return {
    id: row.id,
    studentId: row.studentId,
    type: row.type,
    reason: row.reason,
    destination: row.destination,
    exitAt: row.exitAt,
    expectedReturnAt: row.expectedReturnAt,
    actualReturnAt: row.actualReturnAt,
    status: row.status,
    approvedById: row.approvedById,
    approvedAt: row.approvedAt,
    approvalRemarks: row.approvalRemarks ?? null,
    rejectionReason: row.rejectionReason,
    checkedOutAt: row.checkedOutAt ?? null,
    checkedOutById: row.checkedOutById ?? null,
    checkedInById: row.checkedInById ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaGatePassesRepository implements GatePassesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateGatePassInput): Promise<GatePassRecord> {
    const row = await this.prisma.gatePass.create({
      data: {
        studentId: input.studentId,
        type: input.type,
        reason: input.reason,
        destination: input.destination,
        exitAt: input.exitAt,
        expectedReturnAt: input.expectedReturnAt,
      },
    });
    return toRecord(row as PrismaGatePassRow);
  }

  async findById(id: string): Promise<GatePassRecord | null> {
    const row = await this.prisma.gatePass.findUnique({ where: { id } });
    return row ? toRecord(row as PrismaGatePassRow) : null;
  }

  async findByStudent(studentId: string): Promise<GatePassRecord[]> {
    const rows = await this.prisma.gatePass.findMany({ where: { studentId } });
    return rows.map((r) => toRecord(r as PrismaGatePassRow));
  }

  async list(query: GatePassListQuery): Promise<GatePassListResult> {
    const where: Prisma.GatePassWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.gatePass.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.gatePass.count({ where }),
    ]);
    return { passes: rows.map((r) => toRecord(r as PrismaGatePassRow)), total };
  }

  async update(id: string, patch: Partial<GatePassRecord>): Promise<GatePassRecord | null> {
    const existing = await this.prisma.gatePass.findUnique({ where: { id } });
    if (!existing) return null;
    const data: Prisma.GatePassUncheckedUpdateInput = {};
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.approvedById !== undefined) data.approvedById = patch.approvedById;
    if (patch.approvedAt !== undefined) data.approvedAt = patch.approvedAt;
    if (patch.approvalRemarks !== undefined) data.approvalRemarks = patch.approvalRemarks;
    if (patch.rejectionReason !== undefined) data.rejectionReason = patch.rejectionReason;
    if (patch.actualReturnAt !== undefined) data.actualReturnAt = patch.actualReturnAt;
    if (patch.checkedOutAt !== undefined) data.checkedOutAt = patch.checkedOutAt;
    if (patch.checkedOutById !== undefined) data.checkedOutById = patch.checkedOutById;
    if (patch.checkedInById !== undefined) data.checkedInById = patch.checkedInById;
    if (patch.reason !== undefined) data.reason = patch.reason;
    if (patch.destination !== undefined) data.destination = patch.destination;
    if (patch.exitAt !== undefined) data.exitAt = patch.exitAt;
    if (patch.expectedReturnAt !== undefined) data.expectedReturnAt = patch.expectedReturnAt;
    if (patch.type !== undefined) data.type = patch.type;
    const row = await this.prisma.gatePass.update({ where: { id }, data });
    return toRecord(row as PrismaGatePassRow);
  }
}
