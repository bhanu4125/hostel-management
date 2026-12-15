import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { AllocationsService } from "../allocations/allocations.service.js";
import { InMemoryAllocationsRepository } from "../allocations/allocations.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { computePositions, isEligibleForBed } from "./waitlist.queue.js";
import { InMemoryWaitlistRepository } from "./waitlist.repository.js";
import { WaitlistService } from "./waitlist.service.js";

const PASSWORD = "Str0ng!Pass99";
const WARDEN = { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" };

async function setup() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const usersRepository = new InMemoryUsersRepository();
  const auditRepository = new InMemoryAuditRepository();
  const auditService = new AuditService(auditRepository);
  const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
  const waitlistRepository = new InMemoryWaitlistRepository();
  const waitlistService = new WaitlistService(
    waitlistRepository,
    allocationsRepository,
    roomsRepository,
    usersRepository,
    auditService,
  );
  const allocationsService = new AllocationsService(
    allocationsRepository,
    roomsRepository,
    usersRepository,
    auditService,
    {
      onBedVacated: (bedId, actorId) =>
        waitlistService.promoteForVacatedBed(bedId, actorId).then(() => undefined),
    },
  );

  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const doubleRoom = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const acDoubleRoom = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "102",
    category: "DOUBLE",
    acType: "AC",
  });
  const singleRoom = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "103",
    category: "SINGLE",
    acType: "NON_AC",
  });
  const bed1 = await roomsService.createBed(doubleRoom.id, { bedNumber: "B1" });
  const bed2 = await roomsService.createBed(doubleRoom.id, { bedNumber: "B2" });
  const acBed = await roomsService.createBed(acDoubleRoom.id, { bedNumber: "B1" });
  const singleBed = await roomsService.createBed(singleRoom.id, { bedNumber: "B1" });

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

  return {
    allocationsService,
    allocationsRepository,
    waitlistService,
    waitlistRepository,
    usersRepository,
    roomsRepository,
    auditRepository,
    bed1,
    bed2,
    acBed,
    singleBed,
    makeStudent,
  };
}

describe("waitlist queue logic", () => {
  it("computes per-category FIFO positions", () => {
    const base = {
      acType: null,
      status: "WAITING" as const,
      promotedBedId: null,
      notes: null,
      updatedAt: new Date(),
    };
    const t = Date.parse("2026-01-01T00:00:00Z");
    const entries = [
      {
        ...base,
        id: "c",
        studentId: "s3",
        category: "SINGLE" as const,
        createdAt: new Date(t + 3000),
      },
      {
        ...base,
        id: "a",
        studentId: "s1",
        category: "DOUBLE" as const,
        createdAt: new Date(t + 1000),
      },
      {
        ...base,
        id: "b",
        studentId: "s2",
        category: "DOUBLE" as const,
        createdAt: new Date(t + 2000),
      },
    ];
    const positions = computePositions(entries);
    expect(positions.get("a")).toBe(1);
    expect(positions.get("b")).toBe(2);
    expect(positions.get("c")).toBe(1);
  });

  it("enforces category, AC preference, account and housing eligibility", () => {
    const bed = {
      id: "bed1",
      roomId: "room1",
      bedNumber: "B1",
      label: null,
      assetTag: null,
      status: "VACANT" as const,
      maintenanceReason: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const room = {
      id: "room1",
      floorId: "floor1",
      roomNumber: "101",
      roomType: "STANDARD",
      category: "DOUBLE" as const,
      acType: "NON_AC" as const,
      capacity: 2,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const entry = {
      id: "e1",
      studentId: "s1",
      category: "DOUBLE" as const,
      acType: "AC" as const,
      status: "WAITING" as const,
      promotedBedId: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const ok = {
      bed,
      room,
      student: { role: "STUDENT", isActive: true },
      hasActiveAllocation: false,
    };
    expect(isEligibleForBed(entry, ok)).toBe(false); // AC wanted, room is NON_AC
    expect(isEligibleForBed({ ...entry, acType: null }, ok)).toBe(true);
    expect(isEligibleForBed({ ...entry, acType: null, category: "SINGLE" }, ok)).toBe(false);
    expect(isEligibleForBed({ ...entry, acType: null }, { ...ok, hasActiveAllocation: true })).toBe(
      false,
    );
    expect(
      isEligibleForBed(
        { ...entry, acType: null },
        { ...ok, student: { role: "STUDENT", isActive: false } },
      ),
    ).toBe(false);
  });
});

describe("WaitlistService.joinWaitlist", () => {
  it("queues students with FIFO positions and rejects duplicates/housed students", async () => {
    const { waitlistService, allocationsService, bed1, makeStudent } = await setup();
    const first = await makeStudent("first@example.com");
    const second = await makeStudent("second@example.com");

    const e1 = await waitlistService.joinWaitlist(
      { id: first.id, role: "STUDENT" },
      { category: "DOUBLE" },
    );
    const e2 = await waitlistService.joinWaitlist(WARDEN, {
      studentId: second.id,
      category: "DOUBLE",
    });
    expect(e1.position).toBe(1);
    expect(e2.position).toBe(2);

    await expect(
      waitlistService.joinWaitlist({ id: first.id, role: "STUDENT" }, { category: "SINGLE" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      waitlistService.joinWaitlist(
        { id: first.id, role: "STUDENT" },
        { studentId: second.id, category: "DOUBLE" },
      ),
    ).rejects.toMatchObject({ statusCode: 403 });

    const housed = await makeStudent("housed@example.com");
    await allocationsService.assignBed(WARDEN.id, { studentId: housed.id, bedId: bed1.id });
    await expect(
      waitlistService.joinWaitlist(WARDEN, { studentId: housed.id, category: "DOUBLE" }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("cancels own entries but not other students' entries", async () => {
    const { waitlistService, makeStudent } = await setup();
    const owner = await makeStudent("owner@example.com");
    const other = await makeStudent("other@example.com");
    const entry = await waitlistService.joinWaitlist(
      { id: owner.id, role: "STUDENT" },
      { category: "SINGLE" },
    );
    await expect(
      waitlistService.cancelEntry({ id: other.id, role: "STUDENT" }, entry.id),
    ).rejects.toMatchObject({ statusCode: 403 });
    const cancelled = await waitlistService.cancelEntry(
      { id: owner.id, role: "STUDENT" },
      entry.id,
    );
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.position).toBeNull();
    await expect(
      waitlistService.cancelEntry({ id: owner.id, role: "STUDENT" }, entry.id),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("WaitlistService auto-promotion on vacate", () => {
  it("promotes the next eligible student when a bed is vacated", async () => {
    const { allocationsService, allocationsRepository, waitlistService, bed1, makeStudent } =
      await setup();
    const occupant = await makeStudent("occupant@example.com");
    const next = await makeStudent("next@example.com");
    const last = await makeStudent("last@example.com");
    const allocation = await allocationsService.assignBed(WARDEN.id, {
      studentId: occupant.id,
      bedId: bed1.id,
    });
    const e1 = await waitlistService.joinWaitlist(WARDEN, {
      studentId: next.id,
      category: "DOUBLE",
    });
    await waitlistService.joinWaitlist(WARDEN, { studentId: last.id, category: "DOUBLE" });

    await allocationsService.vacateBed(WARDEN.id, allocation.id);

    const promotedEntry = await waitlistService.getEntry(e1.id);
    expect(promotedEntry.status).toBe("PROMOTED");
    expect(promotedEntry.promotedBedId).toBe(bed1.id);
    const active = await allocationsRepository.findActiveByBed(bed1.id);
    expect(active?.studentId).toBe(next.id);
    const queue = await waitlistService.listWaitlist({
      page: 1,
      limit: 20,
      status: "WAITING",
      sortOrder: "asc",
    });
    expect(queue.data[0]?.position).toBe(1);
  });

  it("skips AC-mismatched and inactive students without blocking the queue", async () => {
    const {
      allocationsService,
      allocationsRepository,
      usersRepository,
      bed1,
      makeStudent,
      waitlistService,
    } = await setup();
    const occupant = await makeStudent("occupant@example.com");
    const acOnly = await makeStudent("ac@example.com");
    const inactive = await makeStudent("inactive@example.com");
    const eligible = await makeStudent("eligible@example.com");
    const allocation = await allocationsService.assignBed(WARDEN.id, {
      studentId: occupant.id,
      bedId: bed1.id,
    });
    await waitlistService.joinWaitlist(WARDEN, {
      studentId: acOnly.id,
      category: "DOUBLE",
      acType: "AC",
    });
    await waitlistService.joinWaitlist(WARDEN, { studentId: inactive.id, category: "DOUBLE" });
    await usersRepository.updateUser(inactive.id, { isActive: false });
    await waitlistService.joinWaitlist(WARDEN, { studentId: eligible.id, category: "DOUBLE" });

    await allocationsService.vacateBed(WARDEN.id, allocation.id);

    const active = await allocationsRepository.findActiveByBed(bed1.id);
    expect(active?.studentId).toBe(eligible.id);
  });

  it("leaves the bed vacant when nobody matches the room category", async () => {
    const { allocationsService, roomsRepository, waitlistService, singleBed, makeStudent } =
      await setup();
    const occupant = await makeStudent("occupant@example.com");
    const doubleWanter = await makeStudent("double@example.com");
    const allocation = await allocationsService.assignBed(WARDEN.id, {
      studentId: occupant.id,
      bedId: singleBed.id,
    });
    await waitlistService.joinWaitlist(WARDEN, { studentId: doubleWanter.id, category: "DOUBLE" });

    await allocationsService.vacateBed(WARDEN.id, allocation.id);

    expect((await roomsRepository.findBedById(singleBed.id))?.status).toBe("VACANT");
  });
});
