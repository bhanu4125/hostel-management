import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { countBeds, emptyBedCounts } from "./rooms.capacity.js";
import type {
  BedCounts,
  BedListQuery,
  BedListResult,
  BedRecord,
  CreateBedInput,
  CreateRoomInput,
  RoomListQuery,
  RoomListResult,
  RoomRecord,
  UpdateBedInput,
  UpdateRoomInput,
} from "./rooms.types.js";

/**
 * Persistence port for rooms and beds. `updateBedStatus` is the seam the
 * allocation/waitlist/swap modules use to keep Bed.status in step with
 * Allocation rows; the Prisma adapter runs those changes in transactions.
 */
export interface RoomsRepository {
  createRoom(input: CreateRoomInput & { capacity: number }): Promise<RoomRecord>;
  findRoomById(id: string): Promise<RoomRecord | null>;
  findRoomByNumber(floorId: string, roomNumber: string): Promise<RoomRecord | null>;
  listRooms(query: RoomListQuery): Promise<RoomListResult>;
  updateRoom(
    id: string,
    patch: UpdateRoomInput & { capacity?: number },
  ): Promise<RoomRecord | null>;
  countBeds(roomId: string): Promise<BedCounts>;
  /** Batch variant for list views: one grouped query for many rooms. */
  countBedsByRoomIds(roomIds: string[]): Promise<Map<string, BedCounts>>;
  createBed(input: CreateBedInput): Promise<BedRecord>;
  findBedById(id: string): Promise<BedRecord | null>;
  findBedByNumber(roomId: string, bedNumber: string): Promise<BedRecord | null>;
  findBedByAssetTag(assetTag: string): Promise<BedRecord | null>;
  listBeds(query: BedListQuery): Promise<BedListResult>;
  updateBed(id: string, patch: UpdateBedInput): Promise<BedRecord | null>;
  updateBedStatus(
    id: string,
    status: BedRecord["status"],
    maintenanceReason?: string | null,
  ): Promise<BedRecord | null>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryRoomsRepository implements RoomsRepository {
  constructor(
    private readonly rooms: Map<string, RoomRecord> = new Map(),
    private readonly beds: Map<string, BedRecord> = new Map(),
  ) {}

  /** Test/integration helper: direct access to the shared bed store. */
  get bedStore(): Map<string, BedRecord> {
    return this.beds;
  }

  async createRoom(input: CreateRoomInput & { capacity: number }): Promise<RoomRecord> {
    const now = new Date();
    const room: RoomRecord = {
      id: randomUUID(),
      floorId: input.floorId,
      roomNumber: input.roomNumber,
      roomType: input.roomType ?? "STANDARD",
      category: input.category,
      acType: input.acType,
      capacity: input.capacity,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.rooms.set(room.id, room);
    return { ...room };
  }

  async findRoomById(id: string): Promise<RoomRecord | null> {
    const room = this.rooms.get(id);
    return room ? { ...room } : null;
  }

  async findRoomByNumber(floorId: string, roomNumber: string): Promise<RoomRecord | null> {
    const needle = roomNumber.toLowerCase();
    for (const room of this.rooms.values()) {
      if (room.floorId === floorId && room.roomNumber.toLowerCase() === needle) return { ...room };
    }
    return null;
  }

  async listRooms(query: RoomListQuery): Promise<RoomListResult> {
    let rows = [...this.rooms.values()];
    if (query.floorId) rows = rows.filter((r) => r.floorId === query.floorId);
    if (query.category) rows = rows.filter((r) => r.category === query.category);
    if (query.acType) rows = rows.filter((r) => r.acType === query.acType);
    if (query.isActive !== undefined) rows = rows.filter((r) => r.isActive === query.isActive);
    if (query.search) {
      const needle = query.search.toLowerCase();
      rows = rows.filter((r) => r.roomNumber.toLowerCase().includes(needle));
    }
    rows.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
    return {
      rooms: paginate(rows, query.page, query.limit).map((r) => ({ ...r })),
      total: rows.length,
    };
  }

  async updateRoom(
    id: string,
    patch: UpdateRoomInput & { capacity?: number },
  ): Promise<RoomRecord | null> {
    const room = this.rooms.get(id);
    if (!room) return null;
    if (patch.roomNumber !== undefined) room.roomNumber = patch.roomNumber;
    if (patch.category !== undefined) room.category = patch.category;
    if (patch.acType !== undefined) room.acType = patch.acType;
    if (patch.capacity !== undefined) room.capacity = patch.capacity;
    if (patch.roomType !== undefined) room.roomType = patch.roomType;
    if (patch.isActive !== undefined) room.isActive = patch.isActive;
    room.updatedAt = new Date();
    return { ...room };
  }

  async countBeds(roomId: string): Promise<BedCounts> {
    const roomBeds = [...this.beds.values()].filter((b) => b.roomId === roomId && b.isActive);
    return roomBeds.length === 0 ? emptyBedCounts() : countBeds(roomBeds);
  }

  async countBedsByRoomIds(roomIds: string[]): Promise<Map<string, BedCounts>> {
    const wanted = new Set(roomIds);
    const grouped = new Map<string, BedRecord[]>();
    for (const bed of this.beds.values()) {
      if (!bed.isActive || !wanted.has(bed.roomId)) continue;
      const list = grouped.get(bed.roomId) ?? [];
      list.push(bed);
      grouped.set(bed.roomId, list);
    }
    return new Map(roomIds.map((id) => [id, countBeds(grouped.get(id) ?? [])]));
  }

  async createBed(input: CreateBedInput): Promise<BedRecord> {
    const now = new Date();
    const bed: BedRecord = {
      id: randomUUID(),
      roomId: input.roomId,
      bedNumber: input.bedNumber,
      label: input.label ?? null,
      assetTag: input.assetTag ?? null,
      status: "VACANT",
      maintenanceReason: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.beds.set(bed.id, bed);
    return { ...bed };
  }

  async findBedById(id: string): Promise<BedRecord | null> {
    const bed = this.beds.get(id);
    return bed ? { ...bed } : null;
  }

  async findBedByNumber(roomId: string, bedNumber: string): Promise<BedRecord | null> {
    for (const bed of this.beds.values()) {
      if (bed.roomId === roomId && bed.bedNumber === bedNumber) return { ...bed };
    }
    return null;
  }

  async findBedByAssetTag(assetTag: string): Promise<BedRecord | null> {
    for (const bed of this.beds.values()) {
      if (bed.assetTag === assetTag) return { ...bed };
    }
    return null;
  }

  async listBeds(query: BedListQuery): Promise<BedListResult> {
    let rows = [...this.beds.values()];
    if (query.roomId) rows = rows.filter((b) => b.roomId === query.roomId);
    if (query.status) rows = rows.filter((b) => b.status === query.status);
    if (query.isActive !== undefined) rows = rows.filter((b) => b.isActive === query.isActive);
    rows.sort((a, b) => a.bedNumber.localeCompare(b.bedNumber));
    return {
      beds: paginate(rows, query.page, query.limit).map((b) => ({ ...b })),
      total: rows.length,
    };
  }

  async updateBed(id: string, patch: UpdateBedInput): Promise<BedRecord | null> {
    const bed = this.beds.get(id);
    if (!bed) return null;
    if (patch.bedNumber !== undefined) bed.bedNumber = patch.bedNumber;
    if (patch.label !== undefined) bed.label = patch.label;
    if (patch.assetTag !== undefined) bed.assetTag = patch.assetTag;
    if (patch.isActive !== undefined) bed.isActive = patch.isActive;
    bed.updatedAt = new Date();
    return { ...bed };
  }

  async updateBedStatus(
    id: string,
    status: BedRecord["status"],
    maintenanceReason?: string | null,
  ): Promise<BedRecord | null> {
    const bed = this.beds.get(id);
    if (!bed) return null;
    bed.status = status;
    bed.maintenanceReason = status === "MAINTENANCE" ? (maintenanceReason ?? null) : null;
    bed.updatedAt = new Date();
    return { ...bed };
  }
}

export class PrismaRoomsRepository implements RoomsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createRoom(input: CreateRoomInput & { capacity: number }): Promise<RoomRecord> {
    return this.prisma.room.create({
      data: {
        floorId: input.floorId,
        roomNumber: input.roomNumber,
        roomType: input.roomType ?? "STANDARD",
        category: input.category,
        acType: input.acType,
        capacity: input.capacity,
      },
    });
  }

  async findRoomById(id: string): Promise<RoomRecord | null> {
    return this.prisma.room.findUnique({ where: { id } });
  }

  async findRoomByNumber(floorId: string, roomNumber: string): Promise<RoomRecord | null> {
    return this.prisma.room.findFirst({
      where: { floorId, roomNumber: { equals: roomNumber, mode: "insensitive" } },
    });
  }

  async listRooms(query: RoomListQuery): Promise<RoomListResult> {
    const where: Prisma.RoomWhereInput = {};
    if (query.floorId) where.floorId = query.floorId;
    if (query.category) where.category = query.category;
    if (query.acType) where.acType = query.acType;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) where.roomNumber = { contains: query.search, mode: "insensitive" };
    const [rooms, total] = await this.prisma.$transaction([
      this.prisma.room.findMany({
        where,
        orderBy: { roomNumber: "asc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.room.count({ where }),
    ]);
    return { rooms, total };
  }

  async updateRoom(
    id: string,
    patch: UpdateRoomInput & { capacity?: number },
  ): Promise<RoomRecord | null> {
    const existing = await this.prisma.room.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.room.update({
      where: { id },
      data: {
        ...(patch.roomNumber !== undefined ? { roomNumber: patch.roomNumber } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.acType !== undefined ? { acType: patch.acType } : {}),
        ...(patch.capacity !== undefined ? { capacity: patch.capacity } : {}),
        ...(patch.roomType !== undefined ? { roomType: patch.roomType } : {}),
        ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      },
    });
  }

  async countBeds(roomId: string): Promise<BedCounts> {
    const [total, vacant, occupied, reserved, maintenance] = await this.prisma.$transaction([
      this.prisma.bed.count({ where: { roomId, isActive: true } }),
      this.prisma.bed.count({ where: { roomId, isActive: true, status: "VACANT" } }),
      this.prisma.bed.count({ where: { roomId, isActive: true, status: "OCCUPIED" } }),
      this.prisma.bed.count({ where: { roomId, isActive: true, status: "RESERVED" } }),
      this.prisma.bed.count({ where: { roomId, isActive: true, status: "MAINTENANCE" } }),
    ]);
    return { total, vacant, occupied, reserved, maintenance };
  }

  async countBedsByRoomIds(roomIds: string[]): Promise<Map<string, BedCounts>> {
    const result = new Map(roomIds.map((id) => [id, emptyBedCounts()]));
    if (roomIds.length === 0) return result;
    const grouped = await this.prisma.bed.groupBy({
      by: ["roomId", "status"],
      where: { roomId: { in: roomIds }, isActive: true },
      _count: { _all: true },
    });
    for (const row of grouped) {
      const counts = result.get(row.roomId) ?? emptyBedCounts();
      const n = row._count._all;
      counts.total += n;
      if (row.status === "VACANT") counts.vacant += n;
      else if (row.status === "OCCUPIED") counts.occupied += n;
      else if (row.status === "RESERVED") counts.reserved += n;
      else counts.maintenance += n;
      result.set(row.roomId, counts);
    }
    return result;
  }

  async createBed(input: CreateBedInput): Promise<BedRecord> {
    return this.prisma.bed.create({
      data: {
        roomId: input.roomId,
        bedNumber: input.bedNumber,
        label: input.label ?? null,
        assetTag: input.assetTag ?? null,
      },
    });
  }

  async findBedById(id: string): Promise<BedRecord | null> {
    return this.prisma.bed.findUnique({ where: { id } });
  }

  async findBedByNumber(roomId: string, bedNumber: string): Promise<BedRecord | null> {
    return this.prisma.bed.findUnique({ where: { roomId_bedNumber: { roomId, bedNumber } } });
  }

  async findBedByAssetTag(assetTag: string): Promise<BedRecord | null> {
    return this.prisma.bed.findUnique({ where: { assetTag } });
  }

  async listBeds(query: BedListQuery): Promise<BedListResult> {
    const where: Prisma.BedWhereInput = {};
    if (query.roomId) where.roomId = query.roomId;
    if (query.status) where.status = query.status;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    const [beds, total] = await this.prisma.$transaction([
      this.prisma.bed.findMany({
        where,
        orderBy: { bedNumber: "asc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.bed.count({ where }),
    ]);
    return { beds, total };
  }

  async updateBed(id: string, patch: UpdateBedInput): Promise<BedRecord | null> {
    const existing = await this.prisma.bed.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.bed.update({
      where: { id },
      data: {
        ...(patch.bedNumber !== undefined ? { bedNumber: patch.bedNumber } : {}),
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.assetTag !== undefined ? { assetTag: patch.assetTag } : {}),
        ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      },
    });
  }

  async updateBedStatus(
    id: string,
    status: BedRecord["status"],
    maintenanceReason?: string | null,
  ): Promise<BedRecord | null> {
    const existing = await this.prisma.bed.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.bed.update({
      where: { id },
      data: {
        status,
        maintenanceReason: status === "MAINTENANCE" ? (maintenanceReason ?? null) : null,
      },
    });
  }
}
