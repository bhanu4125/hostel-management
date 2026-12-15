import { describe, expect, it } from "vitest";
import { occupancyRate, summarizeCapacity, vacantBedCount } from "./blocks.capacity.js";
import { InMemoryBlocksRepository } from "./blocks.repository.js";
import { BlocksService } from "./blocks.service.js";

async function setup() {
  const repository = new InMemoryBlocksRepository();
  return { repository, service: new BlocksService(repository) };
}

describe("capacity math", () => {
  it("computes occupancy rate and vacant beds, guarding zero beds", () => {
    expect(occupancyRate(0, 0)).toBe(0);
    expect(occupancyRate(4, 1)).toBe(0.25);
    expect(occupancyRate(3, 2)).toBe(0.667);
    expect(vacantBedCount(4, 1)).toBe(3);
    expect(vacantBedCount(2, 5)).toBe(0);
  });

  it("rolls floor counts up into a block summary", () => {
    const summary = summarizeCapacity([
      { roomCount: 2, bedCount: 6, occupiedBedCount: 4 },
      { roomCount: 1, bedCount: 3, occupiedBedCount: 1 },
    ]);
    expect(summary).toEqual({ floorCount: 2, roomCount: 3, bedCount: 9, occupiedBedCount: 5 });
  });
});

describe("BlocksService blocks", () => {
  it("creates a block and rejects case-insensitive duplicate names with 409", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Rosewood A" });
    expect(block.isActive).toBe(true);
    expect(block.floorCount).toBe(0);
    await expect(service.createBlock({ name: "rosewood a" })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("aggregates floor counts into the block view", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Rosewood B" });
    await service.createFloor(block.id, { floorNumber: 0 });
    await service.createFloor(block.id, { floorNumber: 1 });
    const view = await service.getBlock(block.id);
    expect(view.floorCount).toBe(2);
    expect(view.occupancyRate).toBe(0);
  });

  it("renames without clashing with itself and 404s unknown blocks", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Old Name" });
    const renamed = await service.updateBlock(block.id, { name: "Old Name" });
    expect(renamed.name).toBe("Old Name");
    await service.createBlock({ name: "Taken" });
    await expect(service.updateBlock(block.id, { name: "taken" })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.getBlock("550e8400-e29b-41d4-a716-446655440000")).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("soft-deletes by deactivating and refuses a second deactivation", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Legacy Block" });
    const gone = await service.deactivateBlock(block.id);
    expect(gone.isActive).toBe(false);
    await expect(service.deactivateBlock(block.id)).rejects.toMatchObject({ statusCode: 409 });
    const inactive = await service.listBlocks({
      page: 1,
      limit: 20,
      isActive: false,
      sortOrder: "asc",
    });
    expect(inactive.data.map((b) => b.id)).toEqual([block.id]);
  });
});

describe("BlocksService floors", () => {
  it("adds floors, rejecting duplicate numbers within a block", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Maple" });
    const ground = await service.createFloor(block.id, { floorNumber: 0, name: "Ground" });
    expect(ground.roomCount).toBe(0);
    await expect(service.createFloor(block.id, { floorNumber: 0 })).rejects.toMatchObject({
      statusCode: 409,
    });
    // The same number in a different block is fine.
    const other = await service.createBlock({ name: "Maple Annexe" });
    const annexeGround = await service.createFloor(other.id, { floorNumber: 0 });
    expect(annexeGround.floorNumber).toBe(0);
  });

  it("refuses floors on inactive blocks and unknown blocks", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Closed Block" });
    await service.deactivateBlock(block.id);
    await expect(service.createFloor(block.id, { floorNumber: 2 })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(
      service.createFloor("550e8400-e29b-41d4-a716-446655440000", { floorNumber: 1 }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("lists floors in number order and supports renumber/deactivate", async () => {
    const { service } = await setup();
    const block = await service.createBlock({ name: "Ordered" });
    await service.createFloor(block.id, { floorNumber: 2 });
    const first = await service.createFloor(block.id, { floorNumber: 1 });
    const list = await service.listFloors(block.id, { page: 1, limit: 20, sortOrder: "asc" });
    expect(list.data.map((f) => f.floorNumber)).toEqual([1, 2]);

    const renumbered = await service.updateFloor(first.id, { floorNumber: 3 });
    expect(renumbered.floorNumber).toBe(3);
    await expect(service.updateFloor(first.id, { floorNumber: 2 })).rejects.toMatchObject({
      statusCode: 409,
    });

    const gone = await service.deactivateFloor(first.id);
    expect(gone.isActive).toBe(false);
    await expect(service.deactivateFloor(first.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.getFloor("550e8400-e29b-41d4-a716-446655440000")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
