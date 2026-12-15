import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  CreateWaitlistInput,
  WaitlistEntryRecord,
  WaitlistListQuery,
  WaitlistListResult,
  WaitlistStatus,
} from "./waitlist.types.js";

/** Persistence port for waitlist entries (append + status transitions only). */
export interface WaitlistRepository {
  create(input: CreateWaitlistInput): Promise<WaitlistEntryRecord>;
  findById(id: string): Promise<WaitlistEntryRecord | null>;
  findWaitingByStudent(studentId: string): Promise<WaitlistEntryRecord | null>;
  listWaitingByCategory(category: WaitlistEntryRecord["category"]): Promise<WaitlistEntryRecord[]>;
  listWaiting(): Promise<WaitlistEntryRecord[]>;
  list(query: WaitlistListQuery): Promise<WaitlistListResult>;
  updateStatus(
    id: string,
    status: WaitlistStatus,
    promotedBedId?: string | null,
  ): Promise<WaitlistEntryRecord | null>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

function byQueueOrder(a: WaitlistEntryRecord, b: WaitlistEntryRecord): number {
  const byTime = a.createdAt.getTime() - b.createdAt.getTime();
  // Stable for equal timestamps: preserves Map insertion order (FIFO arrival).
  return byTime;
}

export class InMemoryWaitlistRepository implements WaitlistRepository {
  constructor(private readonly entries: Map<string, WaitlistEntryRecord> = new Map()) {}

  async create(input: CreateWaitlistInput): Promise<WaitlistEntryRecord> {
    const now = new Date();
    const entry: WaitlistEntryRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      category: input.category,
      acType: input.acType,
      status: "WAITING",
      promotedBedId: null,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.entries.set(entry.id, entry);
    return { ...entry };
  }

  async findById(id: string): Promise<WaitlistEntryRecord | null> {
    const entry = this.entries.get(id);
    return entry ? { ...entry } : null;
  }

  async findWaitingByStudent(studentId: string): Promise<WaitlistEntryRecord | null> {
    for (const entry of this.entries.values()) {
      if (entry.studentId === studentId && entry.status === "WAITING") return { ...entry };
    }
    return null;
  }

  async listWaitingByCategory(
    category: WaitlistEntryRecord["category"],
  ): Promise<WaitlistEntryRecord[]> {
    return [...this.entries.values()]
      .filter((e) => e.status === "WAITING" && e.category === category)
      .sort(byQueueOrder)
      .map((e) => ({ ...e }));
  }

  async listWaiting(): Promise<WaitlistEntryRecord[]> {
    return [...this.entries.values()]
      .filter((e) => e.status === "WAITING")
      .sort(byQueueOrder)
      .map((e) => ({ ...e }));
  }

  async list(query: WaitlistListQuery): Promise<WaitlistListResult> {
    let rows = [...this.entries.values()];
    if (query.status) rows = rows.filter((e) => e.status === query.status);
    if (query.category) rows = rows.filter((e) => e.category === query.category);
    if (query.studentId) rows = rows.filter((e) => e.studentId === query.studentId);
    rows.sort(byQueueOrder);
    return {
      entries: paginate(rows, query.page, query.limit).map((e) => ({ ...e })),
      total: rows.length,
    };
  }

  async updateStatus(
    id: string,
    status: WaitlistStatus,
    promotedBedId?: string | null,
  ): Promise<WaitlistEntryRecord | null> {
    const entry = this.entries.get(id);
    if (!entry) return null;
    entry.status = status;
    if (promotedBedId !== undefined) entry.promotedBedId = promotedBedId;
    entry.updatedAt = new Date();
    return { ...entry };
  }
}

export class PrismaWaitlistRepository implements WaitlistRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateWaitlistInput): Promise<WaitlistEntryRecord> {
    return this.prisma.waitlistEntry.create({
      data: {
        studentId: input.studentId,
        category: input.category,
        acType: input.acType,
        notes: input.notes,
      },
    });
  }

  async findById(id: string): Promise<WaitlistEntryRecord | null> {
    return this.prisma.waitlistEntry.findUnique({ where: { id } });
  }

  async findWaitingByStudent(studentId: string): Promise<WaitlistEntryRecord | null> {
    return this.prisma.waitlistEntry.findFirst({
      where: { studentId, status: "WAITING" },
      orderBy: { createdAt: "asc" },
    });
  }

  async listWaitingByCategory(
    category: WaitlistEntryRecord["category"],
  ): Promise<WaitlistEntryRecord[]> {
    return this.prisma.waitlistEntry.findMany({
      where: { status: "WAITING", category },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }

  async listWaiting(): Promise<WaitlistEntryRecord[]> {
    return this.prisma.waitlistEntry.findMany({
      where: { status: "WAITING" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }

  async list(query: WaitlistListQuery): Promise<WaitlistListResult> {
    const where: Prisma.WaitlistEntryWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.category) where.category = query.category;
    if (query.studentId) where.studentId = query.studentId;
    const [entries, total] = await this.prisma.$transaction([
      this.prisma.waitlistEntry.findMany({
        where,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.waitlistEntry.count({ where }),
    ]);
    return { entries, total };
  }

  async updateStatus(
    id: string,
    status: WaitlistStatus,
    promotedBedId?: string | null,
  ): Promise<WaitlistEntryRecord | null> {
    const existing = await this.prisma.waitlistEntry.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.waitlistEntry.update({
      where: { id },
      data: {
        status,
        ...(promotedBedId !== undefined ? { promotedBedId } : {}),
      },
    });
  }
}
