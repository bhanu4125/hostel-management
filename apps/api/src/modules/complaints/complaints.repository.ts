import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type {
  ComplaintListQuery,
  ComplaintListResult,
  ComplaintRecord,
  CreateComplaintInput,
} from "./complaints.types.js";

/** Persistence port for complaints. SLA/assignment transitions build on it. */
export interface ComplaintsRepository {
  create(input: CreateComplaintInput & { slaDueAt?: Date | null }): Promise<ComplaintRecord>;
  findById(id: string): Promise<ComplaintRecord | null>;
  list(query: ComplaintListQuery): Promise<ComplaintListResult>;
  update(id: string, patch: Partial<ComplaintRecord>): Promise<ComplaintRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryComplaintsRepository implements ComplaintsRepository {
  constructor(private readonly complaints: Map<string, ComplaintRecord> = new Map()) {}

  async create(input: CreateComplaintInput & { slaDueAt?: Date | null }): Promise<ComplaintRecord> {
    const now = new Date();
    const complaint: ComplaintRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      roomId: input.roomId,
      blockId: input.blockId,
      category: input.category,
      title: input.title,
      description: input.description,
      status: "OPEN",
      priority: input.priority,
      assignedToId: null,
      slaDueAt: input.slaDueAt ?? null,
      resolutionNotes: null,
      resolvedAt: null,
      closedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.complaints.set(complaint.id, complaint);
    return { ...complaint };
  }

  async findById(id: string): Promise<ComplaintRecord | null> {
    const complaint = this.complaints.get(id);
    return complaint ? { ...complaint } : null;
  }

  async list(query: ComplaintListQuery): Promise<ComplaintListResult> {
    let rows = [...this.complaints.values()];
    if (query.studentId) rows = rows.filter((c) => c.studentId === query.studentId);
    if (query.roomId) rows = rows.filter((c) => c.roomId === query.roomId);
    if (query.blockId) rows = rows.filter((c) => c.blockId === query.blockId);
    if (query.category) rows = rows.filter((c) => c.category === query.category);
    if (query.status) rows = rows.filter((c) => c.status === query.status);
    if (query.priority) rows = rows.filter((c) => c.priority === query.priority);
    if (query.assignedToId) rows = rows.filter((c) => c.assignedToId === query.assignedToId);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      complaints: paginate(rows, query.page, query.limit).map((c) => ({ ...c })),
      total: rows.length,
    };
  }

  async update(id: string, patch: Partial<ComplaintRecord>): Promise<ComplaintRecord | null> {
    const complaint = this.complaints.get(id);
    if (!complaint) return null;
    Object.assign(complaint, patch, { id: complaint.id, createdAt: complaint.createdAt });
    complaint.updatedAt = new Date();
    return { ...complaint };
  }

  async deleteById(id: string): Promise<boolean> {
    return this.complaints.delete(id);
  }
}

type PrismaComplaintRow = Omit<ComplaintRecord, "slaDueAt" | "closedAt"> & {
  slaDueAt?: Date | null;
  closedAt?: Date | null;
};

function toRecord(row: PrismaComplaintRow): ComplaintRecord {
  return { ...row, slaDueAt: row.slaDueAt ?? null, closedAt: row.closedAt ?? null };
}

export class PrismaComplaintsRepository implements ComplaintsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateComplaintInput & { slaDueAt?: Date | null }): Promise<ComplaintRecord> {
    const row = await this.prisma.complaint.create({
      data: {
        studentId: input.studentId,
        roomId: input.roomId,
        blockId: input.blockId,
        category: input.category,
        title: input.title,
        description: input.description,
        priority: input.priority,
      },
    });
    return toRecord(row as unknown as PrismaComplaintRow);
  }

  async findById(id: string): Promise<ComplaintRecord | null> {
    const row = await this.prisma.complaint.findUnique({ where: { id } });
    return row ? toRecord(row as unknown as PrismaComplaintRow) : null;
  }

  async list(query: ComplaintListQuery): Promise<ComplaintListResult> {
    const where: Prisma.ComplaintWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    if (query.roomId) where.roomId = query.roomId;
    if (query.blockId) where.blockId = query.blockId;
    if (query.category) where.category = query.category;
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.assignedToId) where.assignedToId = query.assignedToId;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.complaint.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.complaint.count({ where }),
    ]);
    return {
      complaints: rows.map((r) => toRecord(r as unknown as PrismaComplaintRow)),
      total,
    };
  }

  async update(id: string, patch: Partial<ComplaintRecord>): Promise<ComplaintRecord | null> {
    const existing = await this.prisma.complaint.findUnique({ where: { id } });
    if (!existing) return null;
    const data: Prisma.ComplaintUncheckedUpdateInput = {};
    if (patch.roomId !== undefined) data.roomId = patch.roomId;
    if (patch.blockId !== undefined) data.blockId = patch.blockId;
    if (patch.category !== undefined) data.category = patch.category;
    if (patch.title !== undefined) data.title = patch.title;
    if (patch.description !== undefined) data.description = patch.description;
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.priority !== undefined) data.priority = patch.priority;
    if (patch.assignedToId !== undefined) data.assignedToId = patch.assignedToId;
    if (patch.slaDueAt !== undefined) data.slaDueAt = patch.slaDueAt;
    if (patch.resolutionNotes !== undefined) data.resolutionNotes = patch.resolutionNotes;
    if (patch.resolvedAt !== undefined) data.resolvedAt = patch.resolvedAt;
    if (patch.closedAt !== undefined) data.closedAt = patch.closedAt;
    const row = await this.prisma.complaint.update({ where: { id }, data });
    return toRecord(row as unknown as PrismaComplaintRow);
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.prisma.complaint.deleteMany({ where: { id } });
    return result.count > 0;
  }
}

export type { BlocksRepository, RoomsRepository };
