import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaFilesRepository } from "./files.repository.js";

/**
 * Adapter contract tests: the Prisma adapters translate port calls into
 * Prisma queries. These stubbed-client tests pin down the exact query
 * shapes (where/order/skip/take) so a refactor cannot silently change
 * semantics — the in-memory adapters cover behaviour, these cover wiring.
 */
function fakePrisma() {
  const rows = [
    {
      id: "f1",
      ownerId: "u1",
      filename: "a.jpg",
      mimeType: "image/jpeg",
      size: 10,
      storageKey: "u1/k.jpg",
      entityType: "Complaint",
      entityId: "c1",
      createdAt: new Date(),
    },
  ];
  const storedFile = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "f2",
      createdAt: new Date(),
      ...data,
    })),
    findUnique: vi.fn(async () => rows[0]),
    findMany: vi.fn(async () => rows),
    count: vi.fn(async () => rows.length),
    deleteMany: vi.fn(async () => ({ count: 1 })),
  };
  const prisma = {
    storedFile,
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[])),
  };
  return { prisma: prisma as unknown as PrismaClient, storedFile, fake: prisma };
}

describe("PrismaFilesRepository", () => {
  it("maps create/listByOwner/listByEntity/delete to the expected queries", async () => {
    const { prisma, storedFile } = fakePrisma();
    const repo = new PrismaFilesRepository(prisma);

    await repo.create({
      ownerId: "u1",
      filename: "b.png",
      mimeType: "image/png",
      size: 3,
      storageKey: "u1/k2.png",
      entityType: null,
      entityId: null,
    });
    expect(storedFile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ownerId: "u1", storageKey: "u1/k2.png" }),
    });

    const owned = await repo.listByOwner("u1", 2, 10);
    expect(storedFile.findMany).toHaveBeenCalledWith({
      where: { ownerId: "u1" },
      orderBy: { createdAt: "desc" },
      skip: 10,
      take: 10,
    });
    expect(owned.total).toBe(1);
    expect(owned.files[0]?.filename).toBe("a.jpg");

    await repo.listByEntity("Complaint", "c1");
    expect(storedFile.findMany).toHaveBeenLastCalledWith({
      where: { entityType: "Complaint", entityId: "c1" },
      orderBy: { createdAt: "asc" },
    });

    await repo.listByEntityType("Gallery");
    expect(storedFile.findMany).toHaveBeenLastCalledWith({
      where: { entityType: "Gallery" },
      orderBy: { createdAt: "desc" },
    });

    expect(await repo.delete("f1")).toBe(true);
    expect(storedFile.deleteMany).toHaveBeenCalledWith({ where: { id: "f1" } });
  });
});
