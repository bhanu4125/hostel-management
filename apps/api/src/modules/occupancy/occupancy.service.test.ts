import { describe, expect, it, vi } from "vitest";
import { CacheService } from "../../cache/cache.service.js";
import { MemoryKeyValueStore } from "../../cache/redis-client.js";
import { hashPassword } from "../auth/auth.security.js";
import { AllocationsService } from "../allocations/allocations.service.js";
import { InMemoryAllocationsRepository } from "../allocations/allocations.repository.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { effectiveBedStatus } from "./occupancy.aggregate.js";
import { InMemoryOccupancyRepository } from "./occupancy.repository.js";
import { OccupancyService } from "./occupancy.service.js";

const PASSWORD = "Str0ng!Pass99";
const WARDEN_ID = "550e8400-e29b-41d4-a716-446655440001";

async function setup() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const usersRepository = new InMemoryUsersRepository();
  const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
  const allocationsService = new AllocationsService(
    allocationsRepository,
    roomsRepository,
    usersRepository,
  );
  const occupancyRepository = new InMemoryOccupancyRepository(
    blocksRepository,
    roomsRepository,
    allocationsRepository,
  );
  const snapshotSpy = vi.spyOn(occupancyRepository, "getSnapshot");
  const service = new OccupancyService(
    occupancyRepository,
    new CacheService(new MemoryKeyValueStore()),
  );

  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor1 = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const floor2 = await blocksService.createFloor(block.id, { floorNumber: 2 });

  const doubleRoom = await roomsService.createRoom({
    floorId: floor1.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const singleAcRoom = await roomsService.createRoom({
    floorId: floor1.id,
    roomNumber: "102",
    category: "SINGLE",
    acType: "AC",
  });
  const tripleRoom = await roomsService.createRoom({
    floorId: floor2.id,
    roomNumber: "201",
    category: "TRIPLE",
    acType: "NON_AC",
  });

  const bed101B1 = await roomsService.createBed(doubleRoom.id, { bedNumber: "B1" });
  const bed101B2 = await roomsService.createBed(doubleRoom.id, { bedNumber: "B2" });
  const bed102B1 = await roomsService.createBed(singleAcRoom.id, { bedNumber: "B1" });
  const bed201B1 = await roomsService.createBed(tripleRoom.id, { bedNumber: "B1" });
  const bed201B2 = await roomsService.createBed(tripleRoom.id, { bedNumber: "B2" });
  await roomsService.createBed(tripleRoom.id, { bedNumber: "B3" });

  await roomsService.setMaintenance(bed102B1.id, { locked: true, reason: "AC repair" });
  await roomsService.setBedStatus(bed201B2.id, { status: "RESERVED" });

  async function makeStudent(email: string) {
    return usersRepository.createUser({
      fullName: "Stu Dent",
      email,
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });
  }
  const occupant1 = await makeStudent("one@example.com");
  const occupant2 = await makeStudent("two@example.com");
  await allocationsService.assignBed(WARDEN_ID, { studentId: occupant1.id, bedId: bed101B1.id });
  await allocationsService.assignBed(WARDEN_ID, { studentId: occupant2.id, bedId: bed201B1.id });

  return {
    service,
    snapshotSpy,
    allocationsService,
    block,
    bed101B2,
    occupant1,
    makeStudent,
  };
}

describe("effectiveBedStatus", () => {
  it("trusts ACTIVE allocations over stale stored status, except maintenance", () => {
    const bed = {
      id: "b1",
      roomId: "r1",
      bedNumber: "B1",
      label: null,
      assetTag: null,
      status: "OCCUPIED" as const,
      maintenanceReason: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(effectiveBedStatus(bed, new Map())).toEqual({ status: "VACANT", studentId: null });
    expect(effectiveBedStatus(bed, new Map([["b1", "s1"]]))).toEqual({
      status: "OCCUPIED",
      studentId: "s1",
    });
    expect(effectiveBedStatus({ ...bed, status: "MAINTENANCE" }, new Map([["b1", "s1"]]))).toEqual({
      status: "MAINTENANCE",
      studentId: null,
    });
  });
});

describe("OccupancyService summary", () => {
  it("aggregates totals and per-category counts across blocks and floors", async () => {
    const { service, block } = await setup();
    const summary = await service.getSummary();
    expect(summary.totals).toEqual({
      totalBeds: 6,
      occupied: 2,
      vacant: 2,
      reserved: 1,
      maintenance: 1,
      occupancyRate: 0.333,
    });
    expect(summary.byCategory.SINGLE.totalBeds).toBe(1);
    expect(summary.byCategory.SINGLE.maintenance).toBe(1);
    expect(summary.byCategory.DOUBLE).toMatchObject({ totalBeds: 2, occupied: 1, vacant: 1 });
    expect(summary.byCategory.TRIPLE).toMatchObject({
      totalBeds: 3,
      occupied: 1,
      vacant: 1,
      reserved: 1,
    });
    expect(summary.blocks).toHaveLength(1);
    expect(summary.blocks[0]?.blockId).toBe(block.id);
    expect(summary.blocks[0]?.floors.map((f) => f.floorNumber)).toEqual([1, 2]);
    // Summary strips bed-level detail.
    expect(summary.blocks[0]?.floors[0]).not.toHaveProperty("rooms");
  });
});

describe("OccupancyService heatmap", () => {
  it("nests bed cells with effective statuses and occupant ids", async () => {
    const { service, occupant1 } = await setup();
    const heatmap = await service.getHeatmap();
    const floor1 = heatmap.blocks[0]?.floors[0];
    const room101 = floor1?.rooms.find((r) => r.roomNumber === "101");
    expect(room101?.beds).toHaveLength(2);
    expect(room101?.beds[0]).toMatchObject({ status: "OCCUPIED", studentId: occupant1.id });
    expect(room101?.beds[1]?.status).toBe("VACANT");

    const room102 = floor1?.rooms.find((r) => r.roomNumber === "102");
    expect(room102?.beds[0]?.status).toBe("MAINTENANCE");
    const room201 = heatmap.blocks[0]?.floors[1]?.rooms[0];
    expect(room201?.beds.map((b) => b.status)).toEqual(["OCCUPIED", "RESERVED", "VACANT"]);
  });
});

describe("OccupancyService caching", () => {
  it("serves repeats from cache, refreshes on demand, and invalidates explicitly", async () => {
    const { service, snapshotSpy, allocationsService, bed101B2, makeStudent } = await setup();
    snapshotSpy.mockClear();

    const first = await service.getSummary();
    const second = await service.getSummary();
    expect(second.totals.occupied).toBe(first.totals.occupied);
    expect(snapshotSpy).toHaveBeenCalledTimes(1);

    // A new allocation is invisible until refresh/invalidation (60s TTL).
    const lateStudent = await makeStudent("late@example.com");
    await allocationsService.assignBed(WARDEN_ID, {
      studentId: lateStudent.id,
      bedId: bed101B2.id,
    });
    const cached = await service.getSummary();
    expect(cached.totals.occupied).toBe(2);
    expect(snapshotSpy).toHaveBeenCalledTimes(1);

    const refreshed = await service.getSummary({ refresh: true });
    expect(refreshed.totals.occupied).toBe(3);
    expect(snapshotSpy).toHaveBeenCalledTimes(2);

    await service.invalidate();
    const afterInvalidate = await service.getSummary();
    expect(afterInvalidate.totals.occupied).toBe(3);
    expect(snapshotSpy).toHaveBeenCalledTimes(3);
  });
});
