import { describe, expect, it, vi } from "vitest";
import { CacheService } from "../../cache/cache.service.js";
import { MemoryKeyValueStore } from "../../cache/redis-client.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { ExecutiveAnalyticsService } from "../executive-analytics/executive-analytics.service.js";
import type { ExecutiveAnalyticsRepository } from "../executive-analytics/executive-analytics.repository.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryAllocationsRepository } from "./allocations.repository.js";
import { AllocationsService } from "./allocations.service.js";

const PASSWORD = "Str0ng!Pass99";
const WARDEN_ID = "550e8400-e29b-41d4-a716-446655440001";

async function setup(onAllocationsChanged?: () => Promise<void>) {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const usersRepository = new InMemoryUsersRepository();
  const auditService = new AuditService(new InMemoryAuditRepository());
  const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
  const service = new AllocationsService(
    allocationsRepository,
    roomsRepository,
    usersRepository,
    auditService,
    onAllocationsChanged ? { onAllocationsChanged } : {},
  );

  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const room = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const bed1 = await roomsService.createBed(room.id, { bedNumber: "B1" });
  const bed2 = await roomsService.createBed(room.id, { bedNumber: "B2" });
  const student = await usersRepository.createUser({
    fullName: "Stu Dent",
    email: "stu@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "STUDENT",
  });
  return { service, student, bed1, bed2 };
}

describe("allocation cache invalidation hook", () => {
  it("fires after assign, transfer and vacate", async () => {
    const onAllocationsChanged = vi.fn(async () => undefined);
    const ctx = await setup(onAllocationsChanged);

    const allocation = await ctx.service.assignBed(WARDEN_ID, {
      studentId: ctx.student.id,
      bedId: ctx.bed1.id,
      startDate: "2026-12-01",
    });
    expect(onAllocationsChanged).toHaveBeenCalledTimes(1);

    await ctx.service.transferBed(WARDEN_ID, allocation.id, {
      newBedId: ctx.bed2.id,
      date: "2026-12-10",
    });
    expect(onAllocationsChanged).toHaveBeenCalledTimes(2);

    // Failed mutations do not fire it.
    await expect(
      ctx.service.assignBed(WARDEN_ID, {
        studentId: ctx.student.id,
        bedId: ctx.bed1.id,
        startDate: "2026-12-11",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(onAllocationsChanged).toHaveBeenCalledTimes(2);

    await ctx.service.vacateBed(WARDEN_ID, allocation.id, { endDate: "2026-12-20" });
    expect(onAllocationsChanged).toHaveBeenCalledTimes(3);
  });

  it("never fails the mutation when invalidation throws", async () => {
    const ctx = await setup(async () => {
      throw new Error("redis is down");
    });
    const allocation = await ctx.service.assignBed(WARDEN_ID, {
      studentId: ctx.student.id,
      bedId: ctx.bed1.id,
      startDate: "2026-12-01",
    });
    expect(allocation.status).toBe("ACTIVE");
  });
});

describe("ExecutiveAnalyticsService.invalidate", () => {
  it("drops every cached overview window by prefix", async () => {
    const cache = new CacheService(new MemoryKeyValueStore());
    const service = new ExecutiveAnalyticsService(
      { getSnapshot: vi.fn(async () => ({})) } as unknown as ExecutiveAnalyticsRepository,
      cache,
    );
    await cache.setJSON("analytics:overview:7", { stale: true });
    await cache.setJSON("analytics:overview:30", { stale: true });
    await cache.setJSON("occupancy:summary", { keep: true });

    await service.invalidate();

    expect(await cache.getJSON("analytics:overview:7")).toBeNull();
    expect(await cache.getJSON("analytics:overview:30")).toBeNull();
    expect(await cache.getJSON("occupancy:summary")).toEqual({ keep: true });
  });
});
