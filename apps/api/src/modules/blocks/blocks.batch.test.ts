import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { InMemoryBlocksRepository, PrismaBlocksRepository } from "./blocks.repository.js";

describe("InMemoryBlocksRepository batch capacities", () => {
  it("counts floors per block across the requested ids", async () => {
    const repo = new InMemoryBlocksRepository();
    const a = await repo.createBlock({ name: "A Block" });
    const b = await repo.createBlock({ name: "B Block" });
    await repo.createFloor({ blockId: a.id, floorNumber: 1 });
    await repo.createFloor({ blockId: a.id, floorNumber: 2 });
    await repo.createFloor({ blockId: b.id, floorNumber: 1 });

    const capacities = await repo.getBlockCapacities([a.id, b.id, "missing"]);
    expect(capacities.get(a.id)?.floorCount).toBe(2);
    expect(capacities.get(b.id)?.floorCount).toBe(1);
    expect(capacities.get("missing")?.floorCount).toBe(0);
    expect(await repo.getBlockCapacities([])).toEqual(new Map());
  });
});

describe("PrismaBlocksRepository batch capacities", () => {
  it("aggregates a whole page with constant queries instead of per-block counts", async () => {
    const floorFindMany = vi.fn(async () => [
      { id: "F1", blockId: "B1" },
      { id: "F2", blockId: "B1" },
      { id: "F3", blockId: "B2" },
    ]);
    const roomFindMany = vi.fn(async () => [
      { id: "R1", floorId: "F1" },
      { id: "R2", floorId: "F2" },
      { id: "R3", floorId: "F3" },
    ]);
    const bedGroupBy = vi
      .fn()
      .mockResolvedValueOnce([
        { roomId: "R1", _count: { _all: 2 } },
        { roomId: "R2", _count: { _all: 1 } },
        { roomId: "R3", _count: { _all: 3 } },
      ])
      .mockResolvedValueOnce([{ roomId: "R1", _count: { _all: 1 } }]);
    const prisma = {
      floor: { findMany: floorFindMany },
      room: { findMany: roomFindMany },
      bed: { groupBy: bedGroupBy },
      $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[])),
    } as unknown as PrismaClient;

    const repo = new PrismaBlocksRepository(prisma);
    const capacities = await repo.getBlockCapacities(["B1", "B2"]);

    expect(floorFindMany).toHaveBeenCalledWith({
      where: { blockId: { in: ["B1", "B2"] } },
      select: { id: true, blockId: true },
    });
    expect(roomFindMany).toHaveBeenCalledWith({
      where: { floorId: { in: ["F1", "F2", "F3"] } },
      select: { id: true, floorId: true },
    });
    expect(bedGroupBy).toHaveBeenCalledTimes(2);

    expect(capacities.get("B1")).toEqual({
      floorCount: 2,
      roomCount: 2,
      bedCount: 3,
      occupiedBedCount: 1,
    });
    expect(capacities.get("B2")).toEqual({
      floorCount: 1,
      roomCount: 1,
      bedCount: 3,
      occupiedBedCount: 0,
    });
  });

  it("short-circuits empty batches without querying", async () => {
    const floorFindMany = vi.fn(async () => []);
    const prisma = { floor: { findMany: floorFindMany } } as unknown as PrismaClient;
    const repo = new PrismaBlocksRepository(prisma);
    expect(await repo.getBlockCapacities([])).toEqual(new Map());
    expect(await repo.getFloorCapacities([])).toEqual(new Map());
    expect(floorFindMany).not.toHaveBeenCalled();
  });
});
