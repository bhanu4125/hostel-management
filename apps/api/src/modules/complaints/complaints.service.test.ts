import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryComplaintsRepository } from "./complaints.repository.js";
import { ComplaintsService } from "./complaints.service.js";

const PASSWORD = "Str0ng!Pass99";

async function setup() {
  const usersRepository = new InMemoryUsersRepository();
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const repository = new InMemoryComplaintsRepository();
  const auditRepository = new InMemoryAuditRepository();
  const service = new ComplaintsService(
    repository,
    usersRepository,
    roomsRepository,
    blocksRepository,
    new AuditService(auditRepository),
    () => new Date("2026-12-15T08:00:00.000Z"),
  );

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
  const student = await makeStudent("stu@example.com");
  const blockA = await blocksService.createBlock({ name: "Rosewood A" });
  const blockB = await blocksService.createBlock({ name: "Rosewood B" });
  const floor = await blocksService.createFloor(blockA.id, { floorNumber: 1 });
  const room = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });

  return {
    service,
    repository,
    auditRepository,
    student,
    blockA,
    blockB,
    room,
    asActor: (user: { id: string }) => ({ id: user.id, role: "STUDENT" }),
    warden: { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" },
    makeStudent,
  };
}

describe("ComplaintsService.createComplaint", () => {
  it("creates tickets linked to a room and derives its block", async () => {
    const { service, student, asActor, room, blockA } = await setup();
    const created = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: room.id,
      blockId: null,
      category: "ELECTRICAL",
      title: "Fan not working",
      description: "Ceiling fan stopped on Sunday",
      priority: "HIGH",
    });
    expect(created.status).toBe("OPEN");
    expect(created.blockId).toBe(blockA.id);
    // HIGH priority → 12h SLA from the service clock (2026-12-15T08:00Z).
    expect(created.slaDueAt?.toISOString()).toBe("2026-12-15T20:00:00.000Z");
  });

  it("rejects block/room mismatch and unknown room/block", async () => {
    const { service, student, asActor, room, blockB } = await setup();
    const base = {
      studentId: student.id,
      category: "PLUMBING" as const,
      title: "Leaking tap",
      description: "Washroom tap leaks all day",
      priority: "MEDIUM" as const,
    };
    await expect(
      service.createComplaint(asActor(student), { ...base, roomId: room.id, blockId: blockB.id }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      service.createComplaint(asActor(student), {
        ...base,
        roomId: "550e8400-e29b-41d4-a716-446655440000",
        blockId: null,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      service.createComplaint(asActor(student), {
        ...base,
        roomId: null,
        blockId: "550e8400-e29b-41d4-a716-446655440000",
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("enforces ownership and account rules", async () => {
    const { service, student, asActor, makeStudent } = await setup();
    const other = await makeStudent("other@example.com");
    const base = {
      roomId: null,
      blockId: null,
      category: "INTERNET" as const,
      title: "No Wi-Fi",
      description: "Wi-Fi drops every evening",
      priority: "MEDIUM" as const,
    };
    await expect(
      service.createComplaint(asActor(student), { ...base, studentId: other.id }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("accepts every maintenance category including Wi-Fi/Furniture/Housekeeping", async () => {
    const { service, student, asActor } = await setup();
    for (const category of ["FURNITURE", "HOUSEKEEPING", "INTERNET"] as const) {
      const created = await service.createComplaint(asActor(student), {
        studentId: student.id,
        roomId: null,
        blockId: null,
        category,
        title: `${category} issue`,
        description: "Please look into this soon",
        priority: "LOW",
      });
      expect(created.category).toBe(category);
    }
  });
});

describe("ComplaintsService list/get/update/delete", () => {
  it("scopes student lists and hides others' tickets", async () => {
    const { service, student, asActor, warden, makeStudent } = await setup();
    const mine = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "PLUMBING",
      title: "Leak",
      description: "Tap leaks steadily",
      priority: "MEDIUM",
    });
    const other = await makeStudent("other@example.com");
    await service.createComplaint(asActor(other), {
      studentId: other.id,
      roomId: null,
      blockId: null,
      category: "ELECTRICAL",
      title: "Fuse blown",
      description: "Room lights flicker",
      priority: "URGENT",
    });

    const ownList = await service.listComplaints(asActor(student), {
      page: 1,
      limit: 20,
      sortOrder: "desc",
    });
    expect(ownList.data.map((c) => c.id)).toEqual([mine.id]);
    const all = await service.listComplaints(warden, { page: 1, limit: 20, sortOrder: "desc" });
    expect(all.meta?.total).toBe(2);
    await expect(service.getComplaint(asActor(student), other.id)).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(service.getComplaint(asActor(other), mine.id)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("lets owners edit while OPEN and staff anytime except CLOSED", async () => {
    const { service, repository, student, asActor, warden, makeStudent } = await setup();
    const created = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "FURNITURE",
      title: "Broken chair",
      description: "Chair leg is cracked",
      priority: "LOW",
    });
    const edited = await service.updateComplaint(asActor(student), created.id, {
      title: "Broken study chair",
      priority: "MEDIUM",
    });
    expect(edited.title).toBe("Broken study chair");

    const other = await makeStudent("other@example.com");
    await expect(
      service.updateComplaint(asActor(other), created.id, { title: "Hijack" }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await repository.update(created.id, { status: "ASSIGNED" });
    await expect(
      service.updateComplaint(asActor(student), created.id, { title: "Too late" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    const staffEdit = await service.updateComplaint(warden, created.id, { priority: "HIGH" });
    expect(staffEdit.priority).toBe("HIGH");

    await repository.update(created.id, { status: "CLOSED" });
    await expect(
      service.updateComplaint(warden, created.id, { title: "Reopen?" }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("allows staff deletion only", async () => {
    const { service, student, asActor, warden, repository } = await setup();
    const created = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "NOISE",
      title: "Loud corridor",
      description: "Noise past midnight daily",
      priority: "LOW",
    });
    await expect(service.deleteComplaint(asActor(student), created.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    const removed = await service.deleteComplaint(warden, created.id);
    expect(removed.id).toBe(created.id);
    expect(await repository.findById(created.id)).toBeNull();
  });
});
