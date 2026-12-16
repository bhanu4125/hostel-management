import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { NotificationRecord, NotifyInput } from "./notifications.types.js";

/** Persistence port for per-user notifications. */
export interface NotificationsRepository {
  create(input: NotifyInput): Promise<NotificationRecord>;
  listByUser(
    userId: string,
    query: { page: number; limit: number; unreadOnly?: boolean },
  ): Promise<{ notifications: NotificationRecord[]; total: number }>;
  markRead(id: string, userId: string): Promise<NotificationRecord | null>;
  markAllRead(userId: string): Promise<number>;
  countUnread(userId: string): Promise<number>;
}

export class InMemoryNotificationsRepository implements NotificationsRepository {
  constructor(private readonly notifications: Map<string, NotificationRecord> = new Map()) {}

  async create(input: NotifyInput): Promise<NotificationRecord> {
    const record: NotificationRecord = {
      id: randomUUID(),
      userId: input.userId,
      title: input.title,
      body: input.body,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      isRead: false,
      createdAt: new Date(),
    };
    this.notifications.set(record.id, record);
    return { ...record };
  }

  async listByUser(
    userId: string,
    query: { page: number; limit: number; unreadOnly?: boolean },
  ): Promise<{ notifications: NotificationRecord[]; total: number }> {
    let rows = [...this.notifications.values()].filter((n) => n.userId === userId);
    if (query.unreadOnly) rows = rows.filter((n) => !n.isRead);
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (query.page - 1) * query.limit;
    return {
      notifications: rows.slice(start, start + query.limit).map((n) => ({ ...n })),
      total: rows.length,
    };
  }

  async markRead(id: string, userId: string): Promise<NotificationRecord | null> {
    const record = this.notifications.get(id);
    if (!record || record.userId !== userId) return null;
    record.isRead = true;
    return { ...record };
  }

  async markAllRead(userId: string): Promise<number> {
    let count = 0;
    for (const record of this.notifications.values()) {
      if (record.userId === userId && !record.isRead) {
        record.isRead = true;
        count += 1;
      }
    }
    return count;
  }

  async countUnread(userId: string): Promise<number> {
    return [...this.notifications.values()].filter((n) => n.userId === userId && !n.isRead).length;
  }
}

export class PrismaNotificationsRepository implements NotificationsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: NotifyInput): Promise<NotificationRecord> {
    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        title: input.title,
        body: input.body,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      },
    });
  }

  async listByUser(
    userId: string,
    query: { page: number; limit: number; unreadOnly?: boolean },
  ): Promise<{ notifications: NotificationRecord[]; total: number }> {
    const where = {
      userId,
      ...(query.unreadOnly ? { isRead: false } : {}),
    };
    const [notifications, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return { notifications, total };
  }

  async markRead(id: string, userId: string): Promise<NotificationRecord | null> {
    const existing = await this.prisma.notification.findFirst({ where: { id, userId } });
    if (!existing) return null;
    return this.prisma.notification.update({ where: { id }, data: { isRead: true } });
  }

  async markAllRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return result.count;
  }

  async countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, isRead: false } });
  }
}
