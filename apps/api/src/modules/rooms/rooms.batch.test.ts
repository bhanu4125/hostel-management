import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { InMemoryRoomsRepository, PrismaRoomsRepository } from "./rooms.repository.js";

describe("countBedsByRoomIds (batch)", () => {
  it("groups in-memory beds per room, missing rooms get zero counts", async () => {
    const repo = new InMemoryRoomsRepository();
    const roomA = await repo.createRoom({
      floorId: "f1",
      roomNumber: "101",
      category: "DOUBLE",
      acType: "NON_AC",
      capacity: 2,
    });
    await repo.createBed({ roomId: roomA.id, bedNumber: "1" });
    const second = await repo.createBed({ roomId: roomA.id, bedNumber: "2" });
    await repo.updateBedStatus(second.id, "RESERVED");

    const counts = await repo.countBedsByRoomIds([roomA.id, "no-such-room"]);
    expect(counts.get(roomA.id)).toEqual({
      total: 2,
      vacant: 1,
      occupied: 0,
      reserved: 1,
      maintenance: 0,
    });
    expect(counts.get("no-such-room")).toEqual({
      total: 0,
      vacant: 0,
      occupied: 0,
      reserved: 0,
      maintenance: 0,
    });
    expect(await repo.countBedsByRoomIds([])).toEqual(new Map());
  });

  it("issues exactly one grouped Prisma query for the whole page", async () => {
    const groupBy = vi.fn(async () => [
      { roomId: "r1", status: "VACANT", _count: { _all: 2 } },
      { roomId: "r1", status: "OCCUPIED", _count: { _all: 1 } },
      { roomId: "r2", status: "MAINTENANCE", _count: { _all: 1 } },
    ]);
    const prisma = { bed: { groupBy } } as unknown as PrismaClient;
    const repo = new PrismaRoomsRepository(prisma);

    const counts = await repo.countBedsByRoomIds(["r1", "r2", "r3"]);
    expect(groupBy).toHaveBeenCalledTimes(1);
    expect(groupBy).toHaveBeenCalledWith({
      by: ["roomId", "status"],
      where: { roomId: { in: ["r1", "r2", "r3"] }, isActive: true },
      _count: { _all: true },
    });
    expect(counts.get("r1")).toEqual({
      total: 3,
      vacant: 2,
      occupied: 1,
      reserved: 0,
      maintenance: 0,
    });
    expect(counts.get("r2")).toEqual({
      total: 1,
      vacant: 0,
      occupied: 0,
      reserved: 0,
      maintenance: 1,
    });
    expect(counts.get("r3")).toEqual({
      total: 0,
      vacant: 0,
      occupied: 0,
      reserved: 0,
      maintenance: 0,
    });
  });
});
