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
import { InMemoryRoomSwapsRepository } from "./room-swaps.repository.js";
import { RoomSwapsService } from "./room-swaps.service.js";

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
  const allocationsService = new AllocationsService(
    allocationsRepository,
    roomsRepository,
    usersRepository,
    auditService,
  );
  const swapsRepository = new InMemoryRoomSwapsRepository();
  const swapsService = new RoomSwapsService(
    swapsRepository,
    allocationsRepository,
    roomsRepository,
    auditService,
  );

  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const roomA = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const roomB = await roomsService.createRoom({
    floorId: floor.id,
    roomNumber: "102",
    category: "DOUBLE",
    acType: "AC",
  });
  const bedA1 = await roomsService.createBed(roomA.id, { bedNumber: "B1" });
  const bedA2 = await roomsService.createBed(roomA.id, { bedNumber: "B2" });
  const bedB1 = await roomsService.createBed(roomB.id, { bedNumber: "B1" });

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
  const asActor = (user: { id: string }) => ({ id: user.id, role: "STUDENT" });

  return {
    allocationsService,
    allocationsRepository,
    roomsRepository,
    swapsService,
    bedA1,
    bedA2,
    bedB1,
    makeStudent,
    asActor,
  };
}

async function housedStudent(ctx: Awaited<ReturnType<typeof setup>>, email: string, bedId: string) {
  const student = await ctx.makeStudent(email);
  await ctx.allocationsService.assignBed(WARDEN.id, { studentId: student.id, bedId });
  return student;
}

describe("RoomSwapsService mutual swaps", () => {
  it("runs submit → partner accept → warden approve and exchanges beds atomically", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);
    const b = await housedStudent(ctx, "b@example.com", ctx.bedB1.id);

    const swap = await ctx.swapsService.submit(ctx.asActor(a), {
      type: "MUTUAL",
      partnerId: b.id,
    });
    expect(swap.status).toBe("PENDING");
    expect(swap.targetBedId).toBe(ctx.bedB1.id);

    // Warden cannot approve before the partner accepts.
    await expect(ctx.swapsService.approve(WARDEN, swap.id)).rejects.toMatchObject({
      statusCode: 409,
    });
    // A third party cannot accept on the partner's behalf.
    const c = await housedStudent(ctx, "c@example.com", ctx.bedA2.id);
    await expect(ctx.swapsService.accept(ctx.asActor(c), swap.id)).rejects.toMatchObject({
      statusCode: 403,
    });

    const accepted = await ctx.swapsService.accept(ctx.asActor(b), swap.id);
    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.partnerAcceptedAt).not.toBeNull();

    const approved = await ctx.swapsService.approve(WARDEN, swap.id);
    expect(approved.status).toBe("APPROVED");

    const aAlloc = await ctx.allocationsRepository.findActiveByStudent(a.id);
    const bAlloc = await ctx.allocationsRepository.findActiveByStudent(b.id);
    expect(aAlloc?.bedId).toBe(ctx.bedB1.id);
    expect(bAlloc?.bedId).toBe(ctx.bedA1.id);
    expect((await ctx.roomsRepository.findBedById(ctx.bedA1.id))?.status).toBe("OCCUPIED");
    expect((await ctx.roomsRepository.findBedById(ctx.bedB1.id))?.status).toBe("OCCUPIED");
  });

  it("rejects self-swaps, partners without beds, and duplicate open requests", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);
    const wanderer = await ctx.makeStudent("wanderer@example.com");

    await expect(
      ctx.swapsService.submit(ctx.asActor(a), { type: "MUTUAL", partnerId: a.id }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      ctx.swapsService.submit(ctx.asActor(a), { type: "MUTUAL", partnerId: wanderer.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      ctx.swapsService.submit(ctx.asActor(wanderer), { type: "VACANT", targetBedId: ctx.bedA2.id }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const b = await housedStudent(ctx, "b@example.com", ctx.bedB1.id);
    await ctx.swapsService.submit(ctx.asActor(a), { type: "MUTUAL", partnerId: b.id });
    await expect(
      ctx.swapsService.submit(ctx.asActor(a), { type: "VACANT", targetBedId: ctx.bedA2.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("fails approval atomically when a bed moved meanwhile", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);
    const b = await housedStudent(ctx, "b@example.com", ctx.bedB1.id);
    const swap = await ctx.swapsService.submit(ctx.asActor(a), {
      type: "MUTUAL",
      partnerId: b.id,
    });
    await ctx.swapsService.accept(ctx.asActor(b), swap.id);

    // B moves to another bed before the warden approves.
    const bAlloc = await ctx.allocationsRepository.findActiveByStudent(b.id);
    await ctx.allocationsService.transferBed(WARDEN.id, bAlloc!.id, { newBedId: ctx.bedA2.id });

    await expect(ctx.swapsService.approve(WARDEN, swap.id)).rejects.toMatchObject({
      statusCode: 409,
    });
    // Nothing changed: A is still on the original bed.
    const aAlloc = await ctx.allocationsRepository.findActiveByStudent(a.id);
    expect(aAlloc?.bedId).toBe(ctx.bedA1.id);
  });
});

describe("RoomSwapsService vacant swaps and lifecycle", () => {
  it("moves a student into a vacant bed on warden approval", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);
    const swap = await ctx.swapsService.submit(ctx.asActor(a), {
      type: "VACANT",
      targetBedId: ctx.bedA2.id,
    });
    const approved = await ctx.swapsService.approve(WARDEN, swap.id);
    expect(approved.status).toBe("APPROVED");
    const alloc = await ctx.allocationsRepository.findActiveByStudent(a.id);
    expect(alloc?.bedId).toBe(ctx.bedA2.id);
    expect((await ctx.roomsRepository.findBedById(ctx.bedA1.id))?.status).toBe("VACANT");
  });

  it("refuses occupied target beds at submission", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);
    await housedStudent(ctx, "b@example.com", ctx.bedA2.id);
    await expect(
      ctx.swapsService.submit(ctx.asActor(a), { type: "VACANT", targetBedId: ctx.bedA2.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("refuses approval when the target bed was taken meanwhile, leaving allocations untouched", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);
    const swap = await ctx.swapsService.submit(ctx.asActor(a), {
      type: "VACANT",
      targetBedId: ctx.bedA2.id,
    });
    // Another student is allocated the target bed before the warden acts.
    await housedStudent(ctx, "b@example.com", ctx.bedA2.id);

    await expect(ctx.swapsService.approve(WARDEN, swap.id)).rejects.toMatchObject({
      statusCode: 409,
    });
    const stillThere = await ctx.swapsService.getSwap(WARDEN, swap.id);
    expect(stillThere.status).toBe("PENDING");
    const aAlloc = await ctx.allocationsRepository.findActiveByStudent(a.id);
    expect(aAlloc?.bedId).toBe(ctx.bedA1.id);
  });

  it("supports warden rejection with a reason and requester cancellation", async () => {
    const ctx = await setup();
    const a = await housedStudent(ctx, "a@example.com", ctx.bedA1.id);

    const first = await ctx.swapsService.submit(ctx.asActor(a), {
      type: "VACANT",
      targetBedId: ctx.bedA2.id,
    });
    const rejected = await ctx.swapsService.reject(WARDEN, first.id, "Fee dues pending");
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejectionReason).toBe("Fee dues pending");
    await expect(ctx.swapsService.approve(WARDEN, first.id)).rejects.toMatchObject({
      statusCode: 409,
    });

    const second = await ctx.swapsService.submit(ctx.asActor(a), {
      type: "VACANT",
      targetBedId: ctx.bedA2.id,
    });
    await expect(ctx.swapsService.cancel(WARDEN, second.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    const cancelled = await ctx.swapsService.cancel(ctx.asActor(a), second.id);
    expect(cancelled.status).toBe("CANCELLED");

    const list = await ctx.swapsService.listSwaps(ctx.asActor(a), {
      page: 1,
      limit: 20,
      sortOrder: "desc",
    });
    expect(list.data).toHaveLength(2);
  });
});
