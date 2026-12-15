import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  CreateRoomSwapInput,
  RoomSwapListQuery,
  RoomSwapListResult,
  RoomSwapRecord,
  RoomSwapStatus,
} from "./room-swaps.types.js";

/** Persistence port for room-swap requests (no hard deletes — lifecycle only). */
export interface RoomSwapsRepository {
  create(input: CreateRoomSwapInput): Promise<RoomSwapRecord>;
  findById(id: string): Promise<RoomSwapRecord | null>;
  findOpenByRequester(requesterId: string): Promise<RoomSwapRecord | null>;
  list(query: RoomSwapListQuery): Promise<RoomSwapListResult>;
  updateStatus(
    id: string,
    patch: {
      status: RoomSwapStatus;
      rejectionReason?: string | null;
      partnerAcceptedAt?: Date | null;
      reviewedById?: string | null;
      reviewedAt?: Date | null;
    },
  ): Promise<RoomSwapRecord | null>;
}

const OPEN_STATUSES: RoomSwapStatus[] = ["PENDING", "ACCEPTED"];

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryRoomSwapsRepository implements RoomSwapsRepository {
  constructor(private readonly requests: Map<string, RoomSwapRecord> = new Map()) {}

  async create(input: CreateRoomSwapInput): Promise<RoomSwapRecord> {
    const now = new Date();
    const record: RoomSwapRecord = {
      id: randomUUID(),
      type: input.type,
      status: "PENDING",
      requesterId: input.requesterId,
      partnerId: input.partnerId,
      currentBedId: input.currentBedId,
      targetBedId: input.targetBedId,
      reason: input.reason,
      rejectionReason: null,
      partnerAcceptedAt: null,
      reviewedById: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.requests.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<RoomSwapRecord | null> {
    const record = this.requests.get(id);
    return record ? { ...record } : null;
  }

  async findOpenByRequester(requesterId: string): Promise<RoomSwapRecord | null> {
    for (const record of this.requests.values()) {
      if (record.requesterId === requesterId && OPEN_STATUSES.includes(record.status)) {
        return { ...record };
      }
    }
    return null;
  }

  async list(query: RoomSwapListQuery): Promise<RoomSwapListResult> {
    let rows = [...this.requests.values()];
    if (query.status) rows = rows.filter((r) => r.status === query.status);
    if (query.type) rows = rows.filter((r) => r.type === query.type);
    if (query.requesterId) rows = rows.filter((r) => r.requesterId === query.requesterId);
    if (query.partnerId) rows = rows.filter((r) => r.partnerId === query.partnerId);
    if (query.involvingStudentId) {
      const id = query.involvingStudentId;
      rows = rows.filter((r) => r.requesterId === id || r.partnerId === id);
    }
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      requests: paginate(rows, query.page, query.limit).map((r) => ({ ...r })),
      total: rows.length,
    };
  }

  async updateStatus(
    id: string,
    patch: {
      status: RoomSwapStatus;
      rejectionReason?: string | null;
      partnerAcceptedAt?: Date | null;
      reviewedById?: string | null;
      reviewedAt?: Date | null;
    },
  ): Promise<RoomSwapRecord | null> {
    const record = this.requests.get(id);
    if (!record) return null;
    record.status = patch.status;
    if (patch.rejectionReason !== undefined) record.rejectionReason = patch.rejectionReason;
    if (patch.partnerAcceptedAt !== undefined) record.partnerAcceptedAt = patch.partnerAcceptedAt;
    if (patch.reviewedById !== undefined) record.reviewedById = patch.reviewedById;
    if (patch.reviewedAt !== undefined) record.reviewedAt = patch.reviewedAt;
    record.updatedAt = new Date();
    return { ...record };
  }
}

export class PrismaRoomSwapsRepository implements RoomSwapsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateRoomSwapInput): Promise<RoomSwapRecord> {
    return this.prisma.roomSwapRequest.create({
      data: {
        type: input.type,
        requesterId: input.requesterId,
        partnerId: input.partnerId,
        currentBedId: input.currentBedId,
        targetBedId: input.targetBedId,
        reason: input.reason,
      },
    });
  }

  async findById(id: string): Promise<RoomSwapRecord | null> {
    return this.prisma.roomSwapRequest.findUnique({ where: { id } });
  }

  async findOpenByRequester(requesterId: string): Promise<RoomSwapRecord | null> {
    return this.prisma.roomSwapRequest.findFirst({
      where: { requesterId, status: { in: ["PENDING", "ACCEPTED"] } },
      orderBy: { createdAt: "desc" },
    });
  }

  async list(query: RoomSwapListQuery): Promise<RoomSwapListResult> {
    const where: Prisma.RoomSwapRequestWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    if (query.requesterId) where.requesterId = query.requesterId;
    if (query.partnerId) where.partnerId = query.partnerId;
    if (query.involvingStudentId) {
      where.OR = [
        { requesterId: query.involvingStudentId },
        { partnerId: query.involvingStudentId },
      ];
    }
    const [requests, total] = await this.prisma.$transaction([
      this.prisma.roomSwapRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.roomSwapRequest.count({ where }),
    ]);
    return { requests, total };
  }

  async updateStatus(
    id: string,
    patch: {
      status: RoomSwapStatus;
      rejectionReason?: string | null;
      partnerAcceptedAt?: Date | null;
      reviewedById?: string | null;
      reviewedAt?: Date | null;
    },
  ): Promise<RoomSwapRecord | null> {
    const existing = await this.prisma.roomSwapRequest.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.roomSwapRequest.update({
      where: { id },
      data: {
        status: patch.status,
        ...(patch.rejectionReason !== undefined ? { rejectionReason: patch.rejectionReason } : {}),
        ...(patch.partnerAcceptedAt !== undefined
          ? { partnerAcceptedAt: patch.partnerAcceptedAt }
          : {}),
        ...(patch.reviewedById !== undefined ? { reviewedById: patch.reviewedById } : {}),
        ...(patch.reviewedAt !== undefined ? { reviewedAt: patch.reviewedAt } : {}),
      },
    });
  }
}
