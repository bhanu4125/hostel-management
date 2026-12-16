import { EventEmitter } from "node:events";
import { paginate } from "@hms/shared";
import { notFound } from "../../common/errors.js";
import type { NotificationsRepository } from "./notifications.repository.js";
import type { NotificationRecord, NotificationView, NotifyInput } from "./notifications.types.js";

export type NotificationListener = (notification: NotificationRecord) => void;

/**
 * Notification core: persisted per-user inbox plus a live in-process
 * emitter the SSE stream (PR #70) subscribes to. `notify` is the single
 * entry point other modules call (complaint transitions wire in here);
 * failures to emit never fail the originating operation.
 */
export class NotificationsService {
  private readonly emitter = new EventEmitter();

  constructor(private readonly repository: NotificationsRepository) {
    this.emitter.setMaxListeners(0); // SSE streams are per-connection listeners
  }

  async notify(input: NotifyInput): Promise<NotificationRecord> {
    const record = await this.repository.create(input);
    this.emitter.emit(`user:${input.userId}`, record);
    return record;
  }

  subscribe(userId: string, listener: NotificationListener): () => void {
    const event = `user:${userId}`;
    this.emitter.on(event, listener);
    return () => {
      this.emitter.off(event, listener);
    };
  }

  async listMine(userId: string, query: { page: number; limit: number; unreadOnly?: boolean }) {
    const { notifications, total } = await this.repository.listByUser(userId, query);
    return paginate(notifications, { page: query.page, limit: query.limit, total });
  }

  async markRead(userId: string, id: string): Promise<NotificationView> {
    const updated = await this.repository.markRead(id, userId);
    if (!updated) throw notFound("Notification");
    return updated;
  }

  async markAllRead(userId: string): Promise<{ markedRead: number }> {
    return { markedRead: await this.repository.markAllRead(userId) };
  }

  async unreadCount(userId: string): Promise<{ unread: number }> {
    return { unread: await this.repository.countUnread(userId) };
  }
}
