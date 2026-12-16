import { describe, expect, it } from "vitest";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { AllocationRecord } from "../allocations/allocations.types.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryNightRollcallRepository } from "./night-rollcall.repository.js";
import { NightRollcallService } from "./night-rollcall.service.js";
import { summarizeRollcall } from "./night-rollcall.summary.js";
import type { NightAttendanceRecord } from "./night-rollcall.types.js";

const WARDEN = { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" };

describe("summarizeRollcall", () => {
  it("counts present/on-leave/absent/unmarked per floor", () => {
    const residents = new Map([
      ["floor-1", ["s1", "s2", "s3", "s4"]],
      ["floor-2", ["s5"]],
    ]);
    const record = (
      studentId: string,
      status: NightAttendanceRecord["status"],
    ): NightAttendanceRecord => ({
      id: `r-${studentId}`,
      date: new Date("2026-12-20T00:00:00Z"),
      floorId: studentId === "s5" ? "floor-2" : "floor-1",
      studentId,
      status,
      markedById: "warden",
      remarks: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const summary = summarizeRollcall("2026-12-20", residents, [
      record("s1", "PRESENT"),
      record("s2", "ON_LEAVE"),
      record("s3", "ABSENT"),
      // s4 unmarked
    ]);
    expect(summary.floors).toHaveLength(2);
    expect(summary.floors[0]).toMatchObject({
      floorId: "floor-1",
      totalResidents: 4,
      present: 1,
      onLeave: 1,
      absent: 1,
      unmarked: 1,
      absentStudentIds: ["s3"],
    });
    expect(summary.totals).toMatchObject({ totalResidents: 5, present: 1, unmarked: 2 });
  });
});

async function setup() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const repository = new InMemoryNightRollcallRepository();
  const auditRepository = new InMemoryAuditRepository();

  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor1 = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const floor2 = await blocksService.createFloor(block.id, { floorNumber: 2 });
  const room1 = await roomsService.createRoom({
    floorId: floor1.id,
    roomNumber: "101",
    category: "TRIPLE",
    acType: "NON_AC",
  });
  const room2 = await roomsService.createRoom({
    floorId: floor2.id,
    roomNumber: "201",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const bed1 = await roomsService.createBed(room1.id, { bedNumber: "B1" });
  const bed2 = await roomsService.createBed(room1.id, { bedNumber: "B2" });
  const bed3 = await roomsService.createBed(room1.id, { bedNumber: "B3" });
  const bed4 = await roomsService.createBed(room2.id, { bedNumber: "B1" });

  const allocations = {
    list: async () => ({
      allocations: [
        { studentId: "s1", bedId: bed1.id },
        { studentId: "s2", bedId: bed2.id },
        { studentId: "s3", bedId: bed3.id },
        { studentId: "s4", bedId: bed4.id },
      ] as AllocationRecord[],
      total: 4,
    }),
  } as unknown as AllocationsRepository;

  const service = new NightRollcallService(
    repository,
    allocations,
    roomsRepository,
    blocksRepository,
    new AuditService(auditRepository),
  );

  return { service, repository, floor1, floor2, auditRepository };
}

describe("NightRollcallService", () => {
  it("records a floor batch and summarizes absentees + unmarked", async () => {
    const { service, floor1 } = await setup();
    const saved = await service.recordBatch(WARDEN, {
      date: new Date("2026-12-20T00:00:00Z"),
      floorId: floor1.id,
      entries: [
        { studentId: "s1", status: "PRESENT" },
        { studentId: "s2", status: "ON_LEAVE", remarks: "Home leave" },
        { studentId: "s3", status: "ABSENT" },
      ],
    });
    expect(saved).toHaveLength(3);
    expect(saved[0]).toMatchObject({ markedById: WARDEN.id, floorId: floor1.id });

    const summary = await service.getSummary("2026-12-20", floor1.id);
    expect(summary.floors).toHaveLength(1);
    expect(summary.floors[0]).toMatchObject({
      totalResidents: 3,
      present: 1,
      onLeave: 1,
      absent: 1,
      unmarked: 0,
      absentStudentIds: ["s3"],
    });
  });

  it("upserts on re-record instead of duplicating", async () => {
    const { service, repository, floor1 } = await setup();
    await service.recordBatch(WARDEN, {
      date: new Date("2026-12-20T00:00:00Z"),
      floorId: floor1.id,
      entries: [{ studentId: "s1", status: "ABSENT" }],
    });
    const again = await service.recordBatch(WARDEN, {
      date: new Date("2026-12-20T00:00:00Z"),
      floorId: floor1.id,
      entries: [{ studentId: "s1", status: "PRESENT", remarks: "Found in library" }],
    });
    expect(again[0]?.status).toBe("PRESENT");
    const all = await repository.listByDate(new Date("2026-12-20T00:00:00Z"), floor1.id);
    expect(all).toHaveLength(1);
  });

  it("rejects duplicates in payload, non-residents, wrong-floor students and unknown floors", async () => {
    const { service, floor1, floor2 } = await setup();
    const date = new Date("2026-12-20T00:00:00Z");
    await expect(
      service.recordBatch(WARDEN, {
        date,
        floorId: floor1.id,
        entries: [
          { studentId: "s1", status: "PRESENT" },
          { studentId: "s1", status: "ABSENT" },
        ],
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    // s4 lives on floor 2.
    await expect(
      service.recordBatch(WARDEN, {
        date,
        floorId: floor1.id,
        entries: [{ studentId: "s4", status: "PRESENT" }],
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      service.recordBatch(WARDEN, {
        date,
        floorId: "550e8400-e29b-41d4-a716-446655440000",
        entries: [{ studentId: "s1", status: "PRESENT" }],
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(floor2.id).toBeTruthy();
  });

  it("lists records and summarizes across floors", async () => {
    const { service, floor1, floor2 } = await setup();
    await service.recordBatch(WARDEN, {
      date: new Date("2026-12-20T00:00:00Z"),
      floorId: floor1.id,
      entries: [{ studentId: "s1", status: "PRESENT" }],
    });
    const records = await service.listRecords("2026-12-20");
    expect(records).toHaveLength(1);
    const summary = await service.getSummary("2026-12-20");
    expect(summary.totals).toMatchObject({ totalResidents: 4, present: 1, unmarked: 3 });
    expect(summary.floors.map((f) => f.floorId)).toContain(floor2.id);
  });
});
