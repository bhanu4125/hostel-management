import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/modules/auth/auth.security.js";
import { buildSeedPlan, SEED_PASSWORD } from "./seed-plan.js";

/**
 * Realistic development seed: roles, blocks/floors/rooms/beds, staff and
 * students (some allocated beds), a full week of mess menus, and fee
 * invoices in every status. Data shape lives in seed-plan.ts (unit-tested
 * without a database); this file executes it against Prisma.
 *
 * DESTRUCTIVE: clears domain tables first. Refuses to run in production
 * unless ALLOW_DESTRUCTIVE_SEED=true is set explicitly.
 */
const prisma = new PrismaClient();

async function clearExistingData(): Promise<void> {
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.visitor.deleteMany();
  await prisma.feeInvoice.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.mealOptOut.deleteMany();
  await prisma.gatePass.deleteMany();
  await prisma.allocation.deleteMany();
  await prisma.bed.deleteMany();
  await prisma.room.deleteMany();
  await prisma.floor.deleteMany();
  await prisma.block.deleteMany();
  await prisma.messMenu.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();
}

async function seed(): Promise<void> {
  if (
    process.env["NODE_ENV"] === "production" &&
    process.env["ALLOW_DESTRUCTIVE_SEED"] !== "true"
  ) {
    throw new Error(
      "Refusing to run destructive seed in production (set ALLOW_DESTRUCTIVE_SEED=true to override)",
    );
  }

  const plan = buildSeedPlan();
  await clearExistingData();

  const roleIds = new Map<string, string>();
  for (const role of plan.roles) {
    const created = await prisma.role.create({
      data: { name: role.name, description: role.description },
    });
    roleIds.set(role.name, created.id);
  }

  const blockIds = new Map<string, string>();
  for (const block of plan.blocks) {
    const created = await prisma.block.create({
      data: { name: block.name, description: block.description },
    });
    blockIds.set(block.name, created.id);
  }

  const floorIds = new Map<string, string>();
  for (const floor of plan.floors) {
    const blockId = blockIds.get(floor.blockName);
    if (!blockId) throw new Error(`Missing block ${floor.blockName}`);
    const created = await prisma.floor.create({
      data: { blockId, floorNumber: floor.floorNumber, name: floor.name },
    });
    floorIds.set(`${floor.blockName}:${floor.floorNumber}`, created.id);
  }

  const roomIds = new Map<string, string>();
  for (const room of plan.rooms) {
    const floorId = floorIds.get(`${room.blockName}:${room.floorNumber}`);
    if (!floorId) throw new Error(`Missing floor for ${room.roomNumber}`);
    const created = await prisma.room.create({
      data: {
        floorId,
        roomNumber: room.roomNumber,
        roomType: room.roomType,
        category: room.capacity >= 3 ? "TRIPLE" : room.capacity === 2 ? "DOUBLE" : "SINGLE",
        capacity: room.capacity,
      },
    });
    roomIds.set(room.roomNumber, created.id);
  }

  const bedIds = new Map<string, string>();
  for (const bed of plan.beds) {
    const roomId = roomIds.get(bed.roomNumber);
    if (!roomId) throw new Error(`Missing room ${bed.roomNumber}`);
    const created = await prisma.bed.create({
      data: { roomId, bedNumber: bed.bedNumber, label: bed.label },
    });
    bedIds.set(`${bed.roomNumber}/${bed.bedNumber}`, created.id);
  }

  // Every seeded account shares the documented seed password.
  const passwordHash = hashPassword(SEED_PASSWORD);
  const userIds = new Map<string, string>();
  for (const user of plan.users) {
    const roleId = roleIds.get(user.role);
    if (!roleId) throw new Error(`Missing role ${user.role}`);
    const created = await prisma.user.create({
      data: {
        email: user.email,
        fullName: user.fullName,
        passwordHash,
        phone: user.phone,
        gender: user.gender,
        roleId,
      },
    });
    userIds.set(user.email, created.id);
  }

  await prisma.allocation.createMany({
    data: plan.allocations.map((allocation) => {
      const studentId = userIds.get(allocation.studentEmail);
      const bedId = bedIds.get(`${allocation.roomNumber}/${allocation.bedNumber}`);
      if (!studentId || !bedId) {
        throw new Error(`Unresolved allocation for ${allocation.studentEmail}`);
      }
      return {
        studentId,
        bedId,
        status: "ACTIVE" as const,
        startDate: new Date(allocation.startDate),
      };
    }),
  });

  // Mirror the allocation repository: an active allocation occupies its bed.
  // Without this, `/rooms` bedCounts (bed.status) and `/occupancy`
  // (active allocations) disagree on the seeded data.
  const allocatedBedIds = plan.allocations
    .map((allocation) => bedIds.get(`${allocation.roomNumber}/${allocation.bedNumber}`))
    .filter((id): id is string => Boolean(id));
  await prisma.bed.updateMany({
    where: { id: { in: allocatedBedIds } },
    data: { status: "OCCUPIED" },
  });

  await prisma.messMenu.createMany({ data: plan.menus });

  const accountantId = userIds.get("accounts@seed.local");
  await prisma.feeInvoice.createMany({
    data: plan.invoices.map((invoice) => {
      const studentId = userIds.get(invoice.studentEmail);
      if (!studentId) {
        throw new Error(`Unresolved invoice student ${invoice.studentEmail}`);
      }
      return {
        studentId,
        issuedById: accountantId ?? null,
        invoiceNumber: invoice.invoiceNumber,
        amount: invoice.amount,
        paidAmount: invoice.paidAmount,
        dueDate: new Date(invoice.dueDate),
        status: invoice.status,
      };
    }),
  });

  process.stdout.write(
    `Seeded: ${plan.roles.length} roles, ${plan.blocks.length} blocks, ` +
      `${plan.floors.length} floors, ${plan.rooms.length} rooms, ${plan.beds.length} beds, ` +
      `${plan.users.length} users, ${plan.allocations.length} allocations, ` +
      `${plan.menus.length} menus, ${plan.invoices.length} invoices\n` +
      `Seed login password for every account: ${SEED_PASSWORD}\n`,
  );
}

seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
