import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  BlockListQuery,
  BlockListResult,
  BlockRecord,
  CapacityCounts,
  CreateBlockInput,
  CreateFloorInput,
  FloorListQuery,
  FloorListResult,
  FloorRecord,
  UpdateBlockInput,
  UpdateFloorInput,
} from "./blocks.types.js";

/**
 * Persistence port for blocks and floors. Capacity counts are aggregated by
 * the adapters (rooms/beds/allocations live in other tables) so the service
 * only ever sees flat counts.
 */
export interface BlocksRepository {
  createBlock(input: CreateBlockInput): Promise<BlockRecord>;
  findBlockById(id: string): Promise<BlockRecord | null>;
  findBlockByName(name: string): Promise<BlockRecord | null>;
  listBlocks(query: BlockListQuery): Promise<BlockListResult>;
  updateBlock(id: string, patch: UpdateBlockInput): Promise<BlockRecord | null>;
  /** Occupancy counts for one block; null when the block does not exist. */
  getBlockCapacity(blockId: string): Promise<CapacityCounts | null>;
  /** Batch variant for list views (constant queries, not N+1). */
  getBlockCapacities(blockIds: string[]): Promise<Map<string, CapacityCounts>>;
  createFloor(input: CreateFloorInput): Promise<FloorRecord>;
  findFloorById(id: string): Promise<FloorRecord | null>;
  findFloorByNumber(blockId: string, floorNumber: number): Promise<FloorRecord | null>;
  listFloors(query: FloorListQuery): Promise<FloorListResult>;
  updateFloor(id: string, patch: UpdateFloorInput): Promise<FloorRecord | null>;
  getFloorCapacity(floorId: string): Promise<Omit<CapacityCounts, "floorCount"> | null>;
  getFloorCapacities(floorIds: string[]): Promise<Map<string, Omit<CapacityCounts, "floorCount">>>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryBlocksRepository implements BlocksRepository {
  /**
   * Injectable maps so later modules (rooms) and integration tests can share
   * one store, mirroring the shared-Map convention of the users adapter.
   * Room/bed counts are zero here until the rooms module shares its store;
   * floor counts are always real.
   */
  constructor(
    private readonly blocks: Map<string, BlockRecord> = new Map(),
    private readonly floors: Map<string, FloorRecord> = new Map(),
  ) {}

  async createBlock(input: CreateBlockInput): Promise<BlockRecord> {
    const now = new Date();
    const block: BlockRecord = {
      id: randomUUID(),
      name: input.name,
      description: input.description ?? null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.blocks.set(block.id, block);
    return { ...block };
  }

  async findBlockById(id: string): Promise<BlockRecord | null> {
    const block = this.blocks.get(id);
    return block ? { ...block } : null;
  }

  async findBlockByName(name: string): Promise<BlockRecord | null> {
    const needle = name.toLowerCase();
    for (const block of this.blocks.values()) {
      if (block.name.toLowerCase() === needle) return { ...block };
    }
    return null;
  }

  async listBlocks(query: BlockListQuery): Promise<BlockListResult> {
    let rows = [...this.blocks.values()];
    if (query.search) {
      const needle = query.search.toLowerCase();
      rows = rows.filter((b) => b.name.toLowerCase().includes(needle));
    }
    if (query.isActive !== undefined) rows = rows.filter((b) => b.isActive === query.isActive);
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return {
      blocks: paginate(rows, query.page, query.limit).map((b) => ({ ...b })),
      total: rows.length,
    };
  }

  async updateBlock(id: string, patch: UpdateBlockInput): Promise<BlockRecord | null> {
    const block = this.blocks.get(id);
    if (!block) return null;
    if (patch.name !== undefined) block.name = patch.name;
    if (patch.description !== undefined) block.description = patch.description;
    if (patch.isActive !== undefined) block.isActive = patch.isActive;
    block.updatedAt = new Date();
    return { ...block };
  }

  async getBlockCapacity(blockId: string): Promise<CapacityCounts | null> {
    if (!this.blocks.has(blockId)) return null;
    const blockFloors = [...this.floors.values()].filter((f) => f.blockId === blockId);
    // Room/bed counts are owned by the rooms module store (PR #19); without a
    // shared store they read as zero rather than guessing.
    return {
      floorCount: blockFloors.length,
      roomCount: 0,
      bedCount: 0,
      occupiedBedCount: 0,
    };
  }

  async getBlockCapacities(blockIds: string[]): Promise<Map<string, CapacityCounts>> {
    const result = new Map<string, CapacityCounts>(
      blockIds.map((id) => [id, { floorCount: 0, roomCount: 0, bedCount: 0, occupiedBedCount: 0 }]),
    );
    for (const floor of this.floors.values()) {
      const counts = result.get(floor.blockId);
      if (counts) counts.floorCount += 1;
    }
    return result;
  }

  async createFloor(input: CreateFloorInput): Promise<FloorRecord> {
    const now = new Date();
    const floor: FloorRecord = {
      id: randomUUID(),
      blockId: input.blockId,
      floorNumber: input.floorNumber,
      name: input.name ?? null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.floors.set(floor.id, floor);
    return { ...floor };
  }

  async findFloorById(id: string): Promise<FloorRecord | null> {
    const floor = this.floors.get(id);
    return floor ? { ...floor } : null;
  }

  async findFloorByNumber(blockId: string, floorNumber: number): Promise<FloorRecord | null> {
    for (const floor of this.floors.values()) {
      if (floor.blockId === blockId && floor.floorNumber === floorNumber) return { ...floor };
    }
    return null;
  }

  async listFloors(query: FloorListQuery): Promise<FloorListResult> {
    let rows = [...this.floors.values()];
    if (query.blockId) rows = rows.filter((f) => f.blockId === query.blockId);
    if (query.isActive !== undefined) rows = rows.filter((f) => f.isActive === query.isActive);
    rows.sort((a, b) => a.floorNumber - b.floorNumber);
    return {
      floors: paginate(rows, query.page, query.limit).map((f) => ({ ...f })),
      total: rows.length,
    };
  }

  async updateFloor(id: string, patch: UpdateFloorInput): Promise<FloorRecord | null> {
    const floor = this.floors.get(id);
    if (!floor) return null;
    if (patch.floorNumber !== undefined) floor.floorNumber = patch.floorNumber;
    if (patch.name !== undefined) floor.name = patch.name;
    if (patch.isActive !== undefined) floor.isActive = patch.isActive;
    floor.updatedAt = new Date();
    return { ...floor };
  }

  async getFloorCapacity(floorId: string): Promise<Omit<CapacityCounts, "floorCount"> | null> {
    if (!this.floors.has(floorId)) return null;
    return { roomCount: 0, bedCount: 0, occupiedBedCount: 0 };
  }

  async getFloorCapacities(
    floorIds: string[],
  ): Promise<Map<string, Omit<CapacityCounts, "floorCount">>> {
    return new Map(floorIds.map((id) => [id, { roomCount: 0, bedCount: 0, occupiedBedCount: 0 }]));
  }
}

export class PrismaBlocksRepository implements BlocksRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createBlock(input: CreateBlockInput): Promise<BlockRecord> {
    return this.prisma.block.create({
      data: { name: input.name, description: input.description ?? null },
    });
  }

  async findBlockById(id: string): Promise<BlockRecord | null> {
    return this.prisma.block.findUnique({ where: { id } });
  }

  async findBlockByName(name: string): Promise<BlockRecord | null> {
    return this.prisma.block.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });
  }

  async listBlocks(query: BlockListQuery): Promise<BlockListResult> {
    const where: Prisma.BlockWhereInput = {};
    if (query.search) where.name = { contains: query.search, mode: "insensitive" };
    if (query.isActive !== undefined) where.isActive = query.isActive;
    const [blocks, total] = await this.prisma.$transaction([
      this.prisma.block.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.block.count({ where }),
    ]);
    return { blocks, total };
  }

  async updateBlock(id: string, patch: UpdateBlockInput): Promise<BlockRecord | null> {
    const existing = await this.prisma.block.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.block.update({ where: { id }, data: patch });
  }

  async getBlockCapacity(blockId: string): Promise<CapacityCounts | null> {
    const block = await this.prisma.block.findUnique({ where: { id: blockId } });
    if (!block) return null;
    const [floorCount, roomCount, bedCount, occupiedBedCount] = await this.prisma.$transaction([
      this.prisma.floor.count({ where: { blockId } }),
      this.prisma.room.count({ where: { floor: { blockId } } }),
      this.prisma.bed.count({ where: { room: { floor: { blockId } } } }),
      this.prisma.bed.count({
        where: {
          room: { floor: { blockId } },
          allocations: { some: { status: "ACTIVE" } },
        },
      }),
    ]);
    return { floorCount, roomCount, bedCount, occupiedBedCount };
  }

  async getBlockCapacities(blockIds: string[]): Promise<Map<string, CapacityCounts>> {
    const result = new Map<string, CapacityCounts>(
      blockIds.map((id) => [id, { floorCount: 0, roomCount: 0, bedCount: 0, occupiedBedCount: 0 }]),
    );
    if (blockIds.length === 0) return result;

    // Constant query count regardless of page size: floors+rooms listings
    // for the requested blocks, then two grouped bed counts.
    const floors = await this.prisma.floor.findMany({
      where: { blockId: { in: blockIds } },
      select: { id: true, blockId: true },
    });
    const floorToBlock = new Map(floors.map((f) => [f.id, f.blockId]));
    for (const floor of floors) {
      const counts = result.get(floor.blockId);
      if (counts) counts.floorCount += 1;
    }

    const floorIds = floors.map((f) => f.id);
    if (floorIds.length === 0) return result;
    const rooms = await this.prisma.room.findMany({
      where: { floorId: { in: floorIds } },
      select: { id: true, floorId: true },
    });
    const roomToBlock = new Map<string, string>();
    for (const room of rooms) {
      const blockId = floorToBlock.get(room.floorId);
      if (!blockId) continue;
      roomToBlock.set(room.id, blockId);
      const counts = result.get(blockId);
      if (counts) counts.roomCount += 1;
    }

    const roomIds = rooms.map((r) => r.id);
    if (roomIds.length === 0) return result;
    const [bedTotals, bedOccupied] = await Promise.all([
      this.prisma.bed.groupBy({
        by: ["roomId"],
        where: { roomId: { in: roomIds } },
        _count: { _all: true },
      }),
      this.prisma.bed.groupBy({
        by: ["roomId"],
        where: { roomId: { in: roomIds }, allocations: { some: { status: "ACTIVE" } } },
        _count: { _all: true },
      }),
    ]);
    for (const row of bedTotals) {
      const blockId = roomToBlock.get(row.roomId);
      const counts = blockId ? result.get(blockId) : undefined;
      if (counts) counts.bedCount += row._count._all;
    }
    for (const row of bedOccupied) {
      const blockId = roomToBlock.get(row.roomId);
      const counts = blockId ? result.get(blockId) : undefined;
      if (counts) counts.occupiedBedCount += row._count._all;
    }
    return result;
  }

  async createFloor(input: CreateFloorInput): Promise<FloorRecord> {
    return this.prisma.floor.create({
      data: {
        blockId: input.blockId,
        floorNumber: input.floorNumber,
        name: input.name ?? null,
      },
    });
  }

  async findFloorById(id: string): Promise<FloorRecord | null> {
    return this.prisma.floor.findUnique({ where: { id } });
  }

  async findFloorByNumber(blockId: string, floorNumber: number): Promise<FloorRecord | null> {
    return this.prisma.floor.findUnique({
      where: { blockId_floorNumber: { blockId, floorNumber } },
    });
  }

  async listFloors(query: FloorListQuery): Promise<FloorListResult> {
    const where: Prisma.FloorWhereInput = {};
    if (query.blockId) where.blockId = query.blockId;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    const [floors, total] = await this.prisma.$transaction([
      this.prisma.floor.findMany({
        where,
        orderBy: { floorNumber: "asc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.floor.count({ where }),
    ]);
    return { floors, total };
  }

  async updateFloor(id: string, patch: UpdateFloorInput): Promise<FloorRecord | null> {
    const existing = await this.prisma.floor.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.floor.update({ where: { id }, data: patch });
  }

  async getFloorCapacity(floorId: string): Promise<Omit<CapacityCounts, "floorCount"> | null> {
    const floor = await this.prisma.floor.findUnique({ where: { id: floorId } });
    if (!floor) return null;
    const [roomCount, bedCount, occupiedBedCount] = await this.prisma.$transaction([
      this.prisma.room.count({ where: { floorId } }),
      this.prisma.bed.count({ where: { room: { floorId } } }),
      this.prisma.bed.count({
        where: { room: { floorId }, allocations: { some: { status: "ACTIVE" } } },
      }),
    ]);
    return { roomCount, bedCount, occupiedBedCount };
  }

  async getFloorCapacities(
    floorIds: string[],
  ): Promise<Map<string, Omit<CapacityCounts, "floorCount">>> {
    const result = new Map<string, Omit<CapacityCounts, "floorCount">>(
      floorIds.map((id) => [id, { roomCount: 0, bedCount: 0, occupiedBedCount: 0 }]),
    );
    if (floorIds.length === 0) return result;

    const rooms = await this.prisma.room.findMany({
      where: { floorId: { in: floorIds } },
      select: { id: true, floorId: true },
    });
    const roomToFloor = new Map(rooms.map((r) => [r.id, r.floorId]));
    for (const room of rooms) {
      const counts = result.get(room.floorId);
      if (counts) counts.roomCount += 1;
    }
    const roomIds = rooms.map((r) => r.id);
    if (roomIds.length === 0) return result;

    const [bedTotals, bedOccupied] = await Promise.all([
      this.prisma.bed.groupBy({
        by: ["roomId"],
        where: { roomId: { in: roomIds } },
        _count: { _all: true },
      }),
      this.prisma.bed.groupBy({
        by: ["roomId"],
        where: { roomId: { in: roomIds }, allocations: { some: { status: "ACTIVE" } } },
        _count: { _all: true },
      }),
    ]);
    for (const row of bedTotals) {
      const floorId = roomToFloor.get(row.roomId);
      const counts = floorId ? result.get(floorId) : undefined;
      if (counts) counts.bedCount += row._count._all;
    }
    for (const row of bedOccupied) {
      const floorId = roomToFloor.get(row.roomId);
      const counts = floorId ? result.get(floorId) : undefined;
      if (counts) counts.occupiedBedCount += row._count._all;
    }
    return result;
  }
}
