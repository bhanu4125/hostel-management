import type { Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaComplaintsRepository } from "./complaints.repository.js";

const ROW = {
  id: "c1",
  studentId: "s1",
  roomId: null,
  blockId: null,
  category: "ELECTRICAL",
  title: "Fan",
  description: "Fan stopped",
  status: "OPEN",
  priority: "HIGH",
  assignedToId: null,
  slaDueAt: null,
  resolutionNotes: null,
  resolvedAt: null,
  closedAt: null,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function fakePrisma() {
  const complaint = {
    findFirst: vi.fn(async () => ROW),
    findUnique: vi.fn(async () => ROW),
    findMany: vi.fn(async () => [ROW]),
    count: vi.fn(async () => 1),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...ROW, ...data })),
    updateMany: vi.fn(async () => ({ count: 1 })),
  };
  const prisma = {
    complaint,
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[])),
  };
  return { prisma: prisma as unknown as PrismaClient, complaint };
}

describe("PrismaComplaintsRepository soft-delete semantics", () => {
  it("live reads filter deletedAt: null; soft delete stamps instead of destroying", async () => {
    const { prisma, complaint } = fakePrisma();
    const repo = new PrismaComplaintsRepository(prisma);

    await repo.findById("c1");
    expect(complaint.findFirst).toHaveBeenCalledWith({ where: { id: "c1", deletedAt: null } });

    await repo.list({ page: 1, limit: 20, status: "OPEN" });
    expect(complaint.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deletedAt: null, status: "OPEN" } satisfies Prisma.ComplaintWhereInput,
      }),
    );

    expect(await repo.deleteById("c1")).toBe(true);
    expect(complaint.updateMany).toHaveBeenCalledWith({
      where: { id: "c1", deletedAt: null },
      data: { deletedAt: expect.any(Date) },
    });
  });

  it("trash listing and restore only touch deleted rows", async () => {
    const { prisma, complaint } = fakePrisma();
    const repo = new PrismaComplaintsRepository(prisma);

    const trash = await repo.listDeleted(1, 20);
    expect(complaint.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: { not: null } } }),
    );
    expect(trash.total).toBe(1);

    expect((await repo.restoreById("c1"))?.deletedAt).toBeNull();
    expect(complaint.findFirst).toHaveBeenCalledWith({
      where: { id: "c1", deletedAt: { not: null } },
    });
    expect(complaint.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { deletedAt: null },
    });
  });
});
