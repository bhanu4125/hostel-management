import { describe, expect, it } from "vitest";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { capacityForCategory, resolveCapacity } from "./rooms.capacity.js";
import { InMemoryRoomsRepository } from "./rooms.repository.js";
import { RoomsService } from "./rooms.service.js";

async function setup() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const service = new RoomsService(roomsRepository, blocksRepository);
  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  return { blocksRepository, blocksService, roomsRepository, service, block, floor };
}

describe("category capacity", () => {
  it("maps SINGLE/DOUBLE/TRIPLE to 1/2/3 and AcType defaults are carried on the room", async () => {
    expect(capacityForCategory("SINGLE")).toBe(1);
    expect(capacityForCategory("DOUBLE")).toBe(2);
    expect(capacityForCategory("TRIPLE")).toBe(3);
    expect(resolveCapacity("DOUBLE")).toBe(2);
    expect(() => resolveCapacity("DOUBLE", 3)).toThrowError(/does not match/);
  });
});

describe("RoomsService rooms", () => {
  it("creates rooms with derived capacity and rejects duplicates/mismatches/inactive floors", async () => {
    const { service, floor } = await setup();
    const room = await service.createRoom({
      floorId: floor.id,
      roomNumber: "101",
      category: "DOUBLE",
      acType: "AC",
    });
    expect(room.capacity).toBe(2);
    expect(room.acType).toBe("AC");
    expect(room.bedCounts.total).toBe(0);

    await expect(
      service.createRoom({
        floorId: floor.id,
        roomNumber: "101",
        category: "SINGLE",
        acType: "NON_AC",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      service.createRoom({
        floorId: floor.id,
        roomNumber: "102",
        category: "TRIPLE",
        acType: "NON_AC",
        capacity: 2,
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      service.createRoom({
        floorId: "550e8400-e29b-41d4-a716-446655440000",
        roomNumber: "103",
        category: "SINGLE",
        acType: "NON_AC",
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("refuses to shrink a category below beds already created", async () => {
    const { service, floor } = await setup();
    const room = await service.createRoom({
      floorId: floor.id,
      roomNumber: "201",
      category: "TRIPLE",
      acType: "NON_AC",
    });
    await service.createBed(room.id, { bedNumber: "B1" });
    await service.createBed(room.id, { bedNumber: "B2" });
    await expect(service.updateRoom(room.id, { category: "SINGLE" })).rejects.toMatchObject({
      statusCode: 409,
    });
    const updated = await service.updateRoom(room.id, { category: "DOUBLE" });
    expect(updated.capacity).toBe(2);
  });

  it("filters rooms by category and AC type", async () => {
    const { service, floor } = await setup();
    await service.createRoom({
      floorId: floor.id,
      roomNumber: "301",
      category: "SINGLE",
      acType: "AC",
    });
    await service.createRoom({
      floorId: floor.id,
      roomNumber: "302",
      category: "TRIPLE",
      acType: "NON_AC",
    });
    const acRooms = await service.listRooms({ page: 1, limit: 20, acType: "AC", sortOrder: "asc" });
    expect(acRooms.data.map((r) => r.roomNumber)).toEqual(["301"]);
    const triples = await service.listRooms({
      page: 1,
      limit: 20,
      category: "TRIPLE",
      sortOrder: "asc",
    });
    expect(triples.meta?.total).toBe(1);
  });
});

describe("RoomsService beds", () => {
  it("creates beds up to capacity with unique numbers and asset tags", async () => {
    const { service, floor } = await setup();
    const room = await service.createRoom({
      floorId: floor.id,
      roomNumber: "401",
      category: "DOUBLE",
      acType: "NON_AC",
    });
    const b1 = await service.createBed(room.id, { bedNumber: "B1", assetTag: "BED-001" });
    expect(b1.status).toBe("VACANT");
    await expect(service.createBed(room.id, { bedNumber: "B1" })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(
      service.createBed(room.id, { bedNumber: "B2", assetTag: "BED-001" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await service.createBed(room.id, { bedNumber: "B2", assetTag: "BED-002" });
    // Room is now at capacity (2).
    await expect(service.createBed(room.id, { bedNumber: "B3" })).rejects.toMatchObject({
      statusCode: 409,
    });
    const view = await service.getRoom(room.id);
    expect(view.bedCounts).toMatchObject({ total: 2, vacant: 2 });
  });

  it("locks beds under maintenance and unlocks them back to vacant", async () => {
    const { service, floor } = await setup();
    const room = await service.createRoom({
      floorId: floor.id,
      roomNumber: "501",
      category: "SINGLE",
      acType: "NON_AC",
    });
    const bed = await service.createBed(room.id, { bedNumber: "B1" });

    await expect(service.setMaintenance(bed.id, { locked: true })).rejects.toMatchObject({
      statusCode: 422,
    });
    const locked = await service.setMaintenance(bed.id, { locked: true, reason: "Broken frame" });
    expect(locked.status).toBe("MAINTENANCE");
    expect(locked.maintenanceReason).toBe("Broken frame");
    await expect(
      service.setMaintenance(bed.id, { locked: true, reason: "Again" }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const unlocked = await service.setMaintenance(bed.id, { locked: false });
    expect(unlocked.status).toBe("VACANT");
    expect(unlocked.maintenanceReason).toBeNull();
  });

  it("refuses maintenance/deactivation for occupied beds and allows reserve toggles", async () => {
    const { service, floor, roomsRepository } = await setup();
    const room = await service.createRoom({
      floorId: floor.id,
      roomNumber: "601",
      category: "DOUBLE",
      acType: "AC",
    });
    const bed = await service.createBed(room.id, { bedNumber: "B1" });
    const other = await service.createBed(room.id, { bedNumber: "B2" });

    const reserved = await service.setBedStatus(other.id, { status: "RESERVED" });
    expect(reserved.status).toBe("RESERVED");

    // Simulate an allocation occupying the bed (PR #20 owns this transition).
    await roomsRepository.updateBedStatus(bed.id, "OCCUPIED");
    await expect(
      service.setMaintenance(bed.id, { locked: true, reason: "Leak" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.deactivateBed(bed.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.deactivateRoom(room.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.getBed("550e8400-e29b-41d4-a716-446655440000")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
