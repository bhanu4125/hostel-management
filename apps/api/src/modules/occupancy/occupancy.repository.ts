import type { PrismaClient } from "@prisma/client";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { OccupancySnapshot } from "./occupancy.types.js";

/**
 * Snapshot port: one flat read of blocks/floors/rooms/beds plus the ACTIVE
 * allocation → student mapping. Aggregation is pure (occupancy.aggregate.ts);
 * the adapters only differ in where the rows come from.
 */
export interface OccupancyRepository {
  getSnapshot(): Promise<OccupancySnapshot>;
}

const BULK_LIMIT = 10_000;

export class InMemoryOccupancyRepository implements OccupancyRepository {
  constructor(
    private readonly blocks: BlocksRepository,
    private readonly rooms: RoomsRepository,
    private readonly allocations: AllocationsRepository,
  ) {}

  async getSnapshot(): Promise<OccupancySnapshot> {
    const [blockResult, floorResult, roomResult, bedResult, allocationResult] = await Promise.all([
      this.blocks.listBlocks({ page: 1, limit: BULK_LIMIT }),
      this.blocks.listFloors({ page: 1, limit: BULK_LIMIT }),
      this.rooms.listRooms({ page: 1, limit: BULK_LIMIT }),
      this.rooms.listBeds({ page: 1, limit: BULK_LIMIT }),
      this.allocations.list({ page: 1, limit: BULK_LIMIT, status: "ACTIVE" }),
    ]);
    return {
      blocks: blockResult.blocks.map((b) => ({ id: b.id, name: b.name, isActive: b.isActive })),
      floors: floorResult.floors.map((f) => ({
        id: f.id,
        blockId: f.blockId,
        floorNumber: f.floorNumber,
        name: f.name,
        isActive: f.isActive,
      })),
      rooms: roomResult.rooms,
      beds: bedResult.beds,
      activeAllocations: allocationResult.allocations.map((a) => ({
        bedId: a.bedId,
        studentId: a.studentId,
      })),
    };
  }
}

export class PrismaOccupancyRepository implements OccupancyRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSnapshot(): Promise<OccupancySnapshot> {
    const [blocks, floors, rooms, beds, activeAllocations] = await this.prisma.$transaction([
      this.prisma.block.findMany({ select: { id: true, name: true, isActive: true } }),
      this.prisma.floor.findMany({
        select: { id: true, blockId: true, floorNumber: true, name: true, isActive: true },
      }),
      this.prisma.room.findMany({
        select: {
          id: true,
          floorId: true,
          roomNumber: true,
          category: true,
          acType: true,
          capacity: true,
          isActive: true,
        },
      }),
      this.prisma.bed.findMany(),
      this.prisma.allocation.findMany({
        where: { status: "ACTIVE" },
        select: { bedId: true, studentId: true },
      }),
    ]);
    return { blocks, floors, rooms, beds, activeAllocations };
  }
}
