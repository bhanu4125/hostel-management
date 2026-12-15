import { describe, expect, it, vi } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryAllocationsRepository } from "./allocations.repository.js";
import { AllocationsService } from "./allocations.service.js";

const PASSWORD = "Str0ng!Pass99";
const WARDEN_ID = "550e8400-e29b-41d4-a716-446655440001";

async function setup() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const usersRepository = new InMemoryUsersRepository();
  const auditRepository = new InMemoryAuditRepository();
  const auditService = new AuditService(auditRepository);
  const onBedVacated = vi.fn(async () => undefined);
  const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
  const service = new AllocationsService(
    allocationsRepository,
    roomsRepository,
    usersRepository,
    auditService,
    { onBedVacated },
  );

  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const room = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const bed1 = await roomsService.createBed(room.id, { bedNumber: "B1", assetTag: "BED-1" });
  const bed2 = await roomsService.createBed(room.id, { bedNumber: "B2", assetTag: "BED-2" });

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
    service,
    roomsService,
    roomsRepository,
    usersRepository,
    auditRepository,
    onBedVacated,
    room,
    bed1,
    bed2,
    makeStudent,
  };
}

describe("AllocationsService.assignBed", () => {
  it("assigns a vacant bed, marks it occupied, and writes an audit entry", async () => {
    const { service, roomsRepository, bed1, makeStudent, auditRepository } = await setup();
    const student = await makeStudent("stu@example.com");
    const record = await service.assignBed(WARDEN_ID, { studentId: student.id, bedId: bed1.id });
    expect(record.status).toBe("ACTIVE");
    expect((await roomsRepository.findBedById(bed1.id))?.status).toBe("OCCUPIED");

    const trail = await auditRepository.list({ page: 1, limit: 10 });
    expect(trail.entries).toHaveLength(1);
    expect(trail.entries[0]).toMatchObject({
      action: "CREATE",
      entity: "Allocation",
      entityId: record.id,
    });
  });

  it("prevents double-booking a bed and double-allocating a student", async () => {
    const { service, bed1, bed2, makeStudent } = await setup();
    const first = await makeStudent("first@example.com");
    const second = await makeStudent("second@example.com");
    await service.assignBed(WARDEN_ID, { studentId: first.id, bedId: bed1.id });

    await expect(
      service.assignBed(WARDEN_ID, { studentId: second.id, bedId: bed1.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      service.assignBed(WARDEN_ID, { studentId: first.id, bedId: bed2.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects unknown/inactive/non-student accounts and unavailable beds", async () => {
    const { service, roomsService, usersRepository, bed1, bed2, makeStudent } = await setup();
    const student = await makeStudent("stu@example.com");
    await expect(
      service.assignBed(WARDEN_ID, {
        studentId: "550e8400-e29b-41d4-a716-446655440000",
        bedId: bed1.id,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });

    const warden = await usersRepository.createUser({
      fullName: "Wanda Warden",
      email: "warden@example.com",
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "FEMALE",
      role: "WARDEN",
    });
    await expect(
      service.assignBed(WARDEN_ID, { studentId: warden.id, bedId: bed1.id }),
    ).rejects.toMatchObject({ statusCode: 422 });

    await usersRepository.updateUser(student.id, { isActive: false });
    await expect(
      service.assignBed(WARDEN_ID, { studentId: student.id, bedId: bed1.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await usersRepository.updateUser(student.id, { isActive: true });

    await roomsService.setMaintenance(bed2.id, { locked: true, reason: "Broken frame" });
    await expect(
      service.assignBed(WARDEN_ID, { studentId: student.id, bedId: bed2.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("AllocationsService vacate/transfer/cancel", () => {
  it("vacates a bed, frees it, fires the hook, and refuses a second vacate", async () => {
    const { service, roomsRepository, bed1, makeStudent, onBedVacated } = await setup();
    const student = await makeStudent("stu@example.com");
    const record = await service.assignBed(WARDEN_ID, {
      studentId: student.id,
      bedId: bed1.id,
      startDate: "2026-07-01",
    });
    const vacated = await service.vacateBed(WARDEN_ID, record.id, { endDate: "2026-12-01" });
    expect(vacated.status).toBe("ENDED");
    expect((await roomsRepository.findBedById(bed1.id))?.status).toBe("VACANT");
    expect(onBedVacated).toHaveBeenCalledWith(bed1.id, WARDEN_ID);
    await expect(service.vacateBed(WARDEN_ID, record.id)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("rejects an end date before the start date", async () => {
    const { service, bed1, makeStudent } = await setup();
    const student = await makeStudent("stu@example.com");
    const record = await service.assignBed(WARDEN_ID, {
      studentId: student.id,
      bedId: bed1.id,
      startDate: "2026-07-01",
    });
    await expect(
      service.vacateBed(WARDEN_ID, record.id, { endDate: "2026-06-01" }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("transfers a student to a vacant bed and frees the old bed", async () => {
    const { service, roomsRepository, bed1, bed2, makeStudent } = await setup();
    const student = await makeStudent("stu@example.com");
    const record = await service.assignBed(WARDEN_ID, { studentId: student.id, bedId: bed1.id });
    const moved = await service.transferBed(WARDEN_ID, record.id, { newBedId: bed2.id });
    expect(moved.bedId).toBe(bed2.id);
    expect((await roomsRepository.findBedById(bed1.id))?.status).toBe("VACANT");
    expect((await roomsRepository.findBedById(bed2.id))?.status).toBe("OCCUPIED");
    await expect(
      service.transferBed(WARDEN_ID, record.id, { newBedId: bed2.id }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("cancels an allocation and lists by student/status", async () => {
    const { service, bed1, makeStudent } = await setup();
    const student = await makeStudent("stu@example.com");
    const record = await service.assignBed(WARDEN_ID, {
      studentId: student.id,
      bedId: bed1.id,
      startDate: "2026-07-01",
    });
    const cancelled = await service.cancelAllocation(WARDEN_ID, record.id, {
      endDate: "2026-08-01",
    });
    expect(cancelled.status).toBe("CANCELLED");
    const list = await service.listAllocations({
      page: 1,
      limit: 20,
      studentId: student.id,
      status: "CANCELLED",
      sortOrder: "asc",
    });
    expect(list.data.map((a) => a.id)).toEqual([record.id]);
    await expect(
      service.getAllocation("550e8400-e29b-41d4-a716-446655440000"),
    ).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
