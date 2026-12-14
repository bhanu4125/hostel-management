import { PrismaClient, type RoleName } from "@prisma/client";

const prisma = new PrismaClient();

const ROLE_DESCRIPTIONS: Record<RoleName, string> = {
  STUDENT: "Hostel resident; manages own gate passes, complaints and meals.",
  WARDEN: "Hostel administrator for residency, allocations and approvals.",
  CARETAKER: "Floor operations: complaints, visitors and room upkeep.",
  MESS_MANAGER: "Runs mess menus and meal opt-out processing.",
  ACCOUNTANT: "Issues fee invoices and records payments.",
  ADMIN: "Full system access.",
};

/**
 * Idempotently upserts the six RBAC roles every environment needs before
 * any user can register. Domain seed data (blocks, rooms) lands with the
 * rooms module in a later phase.
 */
async function seedRoles(): Promise<void> {
  for (const [name, description] of Object.entries(ROLE_DESCRIPTIONS)) {
    await prisma.role.upsert({
      where: { name: name as RoleName },
      update: { description },
      create: { name: name as RoleName, description },
    });
  }
  process.stdout.write(`Seeded ${Object.keys(ROLE_DESCRIPTIONS).length} roles\n`);
}

seedRoles()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
