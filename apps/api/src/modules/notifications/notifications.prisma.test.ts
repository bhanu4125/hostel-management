import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaNotificationsRepository } from "./notifications.repository.js";

function fakePrisma() {
  const notification = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "n1",
      isRead: false,
      createdAt: new Date(),
      ...data,
    })),
    findMany: vi.fn(async () => []),
    count: vi.fn(async () => 3),
    findFirst: vi.fn(async () => ({ id: "n1", userId: "u1", isRead: false })),
    update: vi.fn(async ({ where }: { where: { id: string } }) => ({ id: where.id, isRead: true })),
    updateMany: vi.fn(async () => ({ count: 2 })),
  };
  const prisma = {
    notification,
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[])),
  };
  return { prisma: prisma as unknown as PrismaClient, notification };
}

describe("PrismaNotificationsRepository", () => {
  it("scopes every query to the owning user", async () => {
    const { prisma, notification } = fakePrisma();
    const repo = new PrismaNotificationsRepository(prisma);

    await repo.listByUser("u1", { page: 2, limit: 10, unreadOnly: true });
    expect(notification.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", isRead: false },
      orderBy: { createdAt: "desc" },
      skip: 10,
      take: 10,
    });
    expect(notification.count).toHaveBeenCalledWith({ where: { userId: "u1", isRead: false } });

    await repo.listByUser("u1", { page: 1, limit: 20 });
    expect(notification.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { userId: "u1" } }),
    );

    // markRead must verify ownership before updating.
    const read = await repo.markRead("n1", "u1");
    expect(notification.findFirst).toHaveBeenCalledWith({ where: { id: "n1", userId: "u1" } });
    expect(notification.update).toHaveBeenCalledWith({
      where: { id: "n1" },
      data: { isRead: true },
    });
    expect(read?.isRead).toBe(true);

    expect(await repo.markAllRead("u1")).toBe(2);
    expect(notification.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", isRead: false },
      data: { isRead: true },
    });

    expect(await repo.countUnread("u1")).toBe(3);
    expect(notification.count).toHaveBeenLastCalledWith({ where: { userId: "u1", isRead: false } });
  });

  it("returns null from markRead for another user's notification", async () => {
    const { prisma, notification } = fakePrisma();
    notification.findFirst.mockResolvedValueOnce(null as never);
    const repo = new PrismaNotificationsRepository(prisma);
    expect(await repo.markRead("n1", "someone-else")).toBeNull();
    expect(notification.update).not.toHaveBeenCalled();
  });
});
