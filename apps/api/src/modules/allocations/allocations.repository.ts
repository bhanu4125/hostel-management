import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { conflict } from "../../common/errors.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type {
  AllocationListQuery,
  AllocationListResult,
  AllocationRecord,
  AllocationStatus,
  AssignAllocationInput,
} from "./allocations.types.js";

/**
 * Persistence port for allocations. The assign/vacate/transfer composites are
 * the atomicity seam: Prisma runs them in a transaction (allocation row +
 * Bed.status together); the in-memory adapter performs the same steps over
 * the shared rooms store, so a bed can never show VACANT with an ACTIVE
 * allocation (or vice versa) in either adapter.
 */
export interface AllocationsRepository {
  assign(input: AssignAllocationInput): Promise<AllocationRecord>;
  vacate(
    id: string,
    endDate: Date,
    targetStatus: "ENDED" | "CANCELLED",
  ): Promise<AllocationRecord | null>;
  transfer(id: string, newBedId: string, date: Date): Promise<AllocationRecord | null>;
  /** Atomically exchanges the beds of two ACTIVE allocations (room-swap). */
  swapAllocations(
    firstId: string,
    secondId: string,
  ): Promise<[AllocationRecord, AllocationRecord] | null>;
  findById(id: string): Promise<AllocationRecord | null>;
  findActiveByBed(bedId: string): Promise<AllocationRecord | null>;
  findActiveByStudent(studentId: string): Promise<AllocationRecord | null>;
  list(query: AllocationListQuery): Promise<AllocationListResult>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryAllocationsRepository implements AllocationsRepository {
  constructor(
    private readonly rooms: RoomsRepository,
    private readonly allocations: Map<string, AllocationRecord> = new Map(),
  ) {}

  /** Shared store accessor for the waitlist/swap adapters and tests. */
  get store(): Map<string, AllocationRecord> {
    return this.allocations;
  }

  async assign(input: AssignAllocationInput): Promise<AllocationRecord> {
    const bed = await this.rooms.findBedById(input.bedId);
    if (!bed || bed.status !== "VACANT" || !bed.isActive) {
      throw conflict("Bed is not available for allocation");
    }
    const now = new Date();
    const record: AllocationRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      bedId: input.bedId,
      status: "ACTIVE",
      startDate: input.startDate,
      endDate: null,
      waitlistPosition: null,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.allocations.set(record.id, record);
    await this.rooms.updateBedStatus(input.bedId, "OCCUPIED");
    return { ...record };
  }

  async vacate(
    id: string,
    endDate: Date,
    targetStatus: "ENDED" | "CANCELLED",
  ): Promise<AllocationRecord | null> {
    const record = this.allocations.get(id);
    if (!record) return null;
    record.status = targetStatus satisfies AllocationStatus;
    record.endDate = endDate;
    record.updatedAt = new Date();
    await this.rooms.updateBedStatus(record.bedId, "VACANT");
    return { ...record };
  }

  async transfer(id: string, newBedId: string, _date: Date): Promise<AllocationRecord | null> {
    const record = this.allocations.get(id);
    if (!record) return null;
    const oldBedId = record.bedId;
    record.bedId = newBedId;
    record.updatedAt = new Date();
    await this.rooms.updateBedStatus(oldBedId, "VACANT");
    await this.rooms.updateBedStatus(newBedId, "OCCUPIED");
    return { ...record };
  }

  async findById(id: string): Promise<AllocationRecord | null> {
    const record = this.allocations.get(id);
    return record ? { ...record } : null;
  }

  async swapAllocations(
    firstId: string,
    secondId: string,
  ): Promise<[AllocationRecord, AllocationRecord] | null> {
    const first = this.allocations.get(firstId);
    const second = this.allocations.get(secondId);
    if (!first || !second) return null;
    if (first.status !== "ACTIVE" || second.status !== "ACTIVE") return null;
    const firstBed = first.bedId;
    first.bedId = second.bedId;
    second.bedId = firstBed;
    const now = new Date();
    first.updatedAt = now;
    second.updatedAt = now;
    // Both beds stay OCCUPIED throughout a mutual swap.
    return [{ ...first }, { ...second }];
  }

  async findActiveByBed(bedId: string): Promise<AllocationRecord | null> {
    for (const record of this.allocations.values()) {
      if (record.bedId === bedId && record.status === "ACTIVE") return { ...record };
    }
    return null;
  }

  async findActiveByStudent(studentId: string): Promise<AllocationRecord | null> {
    for (const record of this.allocations.values()) {
      if (record.studentId === studentId && record.status === "ACTIVE") return { ...record };
    }
    return null;
  }

  async list(query: AllocationListQuery): Promise<AllocationListResult> {
    let rows = [...this.allocations.values()];
    if (query.studentId) rows = rows.filter((a) => a.studentId === query.studentId);
    if (query.bedId) rows = rows.filter((a) => a.bedId === query.bedId);
    if (query.status) rows = rows.filter((a) => a.status === query.status);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      allocations: paginate(rows, query.page, query.limit).map((a) => ({ ...a })),
      total: rows.length,
    };
  }
}

export class PrismaAllocationsRepository implements AllocationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async assign(input: AssignAllocationInput): Promise<AllocationRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Conditional update is the double-booking guard under concurrency:
      // only a still-VACANT bed flips to OCCUPIED.
      const flipped = await tx.bed.updateMany({
        where: { id: input.bedId, status: "VACANT", isActive: true },
        data: { status: "OCCUPIED" },
      });
      if (flipped.count === 0) throw conflict("Bed is not available for allocation");
      return tx.allocation.create({
        data: {
          studentId: input.studentId,
          bedId: input.bedId,
          status: "ACTIVE",
          startDate: input.startDate,
          notes: input.notes,
        },
      });
    });
  }

  async vacate(
    id: string,
    endDate: Date,
    targetStatus: "ENDED" | "CANCELLED",
  ): Promise<AllocationRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.allocation.findUnique({ where: { id } });
      if (!existing) return null;
      const updated = await tx.allocation.update({
        where: { id },
        data: { status: targetStatus, endDate },
      });
      await tx.bed.update({ where: { id: existing.bedId }, data: { status: "VACANT" } });
      return updated;
    });
  }

  async transfer(id: string, newBedId: string, _date: Date): Promise<AllocationRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.allocation.findUnique({ where: { id } });
      if (!existing) return null;
      const flipped = await tx.bed.updateMany({
        where: { id: newBedId, status: "VACANT", isActive: true },
        data: { status: "OCCUPIED" },
      });
      if (flipped.count === 0) throw conflict("Target bed is not available");
      const updated = await tx.allocation.update({ where: { id }, data: { bedId: newBedId } });
      await tx.bed.update({ where: { id: existing.bedId }, data: { status: "VACANT" } });
      return updated;
    });
  }

  async findById(id: string): Promise<AllocationRecord | null> {
    return this.prisma.allocation.findUnique({ where: { id } });
  }

  async swapAllocations(
    firstId: string,
    secondId: string,
  ): Promise<[AllocationRecord, AllocationRecord] | null> {
    return this.prisma.$transaction(async (tx) => {
      const first = await tx.allocation.findUnique({ where: { id: firstId } });
      const second = await tx.allocation.findUnique({ where: { id: secondId } });
      if (!first || !second) return null;
      if (first.status !== "ACTIVE" || second.status !== "ACTIVE") return null;
      const updatedFirst = await tx.allocation.update({
        where: { id: firstId },
        data: { bedId: second.bedId },
      });
      const updatedSecond = await tx.allocation.update({
        where: { id: secondId },
        data: { bedId: first.bedId },
      });
      return [updatedFirst, updatedSecond] as [AllocationRecord, AllocationRecord];
    });
  }

  async findActiveByBed(bedId: string): Promise<AllocationRecord | null> {
    return this.prisma.allocation.findFirst({ where: { bedId, status: "ACTIVE" } });
  }

  async findActiveByStudent(studentId: string): Promise<AllocationRecord | null> {
    return this.prisma.allocation.findFirst({ where: { studentId, status: "ACTIVE" } });
  }

  async list(query: AllocationListQuery): Promise<AllocationListResult> {
    const where: Prisma.AllocationWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    if (query.bedId) where.bedId = query.bedId;
    if (query.status) where.status = query.status;
    const [allocations, total] = await this.prisma.$transaction([
      this.prisma.allocation.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.allocation.count({ where }),
    ]);
    return { allocations, total };
  }
}
