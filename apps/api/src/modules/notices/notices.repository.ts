import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { CreateNoticeInput, NoticeRecord } from "./notices.types.js";

/** Persistence port for notices (feed ordering applied by the service). */
export interface NoticesRepository {
  create(input: CreateNoticeInput & { publishedById: string }): Promise<NoticeRecord>;
  findById(id: string): Promise<NoticeRecord | null>;
  listAll(): Promise<NoticeRecord[]>;
  update(id: string, patch: Partial<NoticeRecord>): Promise<NoticeRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

export class InMemoryNoticesRepository implements NoticesRepository {
  constructor(private readonly notices: Map<string, NoticeRecord> = new Map()) {}

  async create(input: CreateNoticeInput & { publishedById: string }): Promise<NoticeRecord> {
    const now = new Date();
    const notice: NoticeRecord = {
      id: randomUUID(),
      title: input.title,
      body: input.body,
      audience: input.audience,
      blockId: input.blockId,
      floorId: input.floorId,
      isPinned: input.isPinned,
      expiresAt: input.expiresAt,
      publishedById: input.publishedById,
      createdAt: now,
      updatedAt: now,
    };
    this.notices.set(notice.id, notice);
    return { ...notice };
  }

  async findById(id: string): Promise<NoticeRecord | null> {
    const notice = this.notices.get(id);
    return notice ? { ...notice } : null;
  }

  async listAll(): Promise<NoticeRecord[]> {
    return [...this.notices.values()].map((n) => ({ ...n }));
  }

  async update(id: string, patch: Partial<NoticeRecord>): Promise<NoticeRecord | null> {
    const notice = this.notices.get(id);
    if (!notice) return null;
    Object.assign(notice, patch, { id: notice.id, createdAt: notice.createdAt });
    notice.updatedAt = new Date();
    return { ...notice };
  }

  async deleteById(id: string): Promise<boolean> {
    return this.notices.delete(id);
  }
}

export class PrismaNoticesRepository implements NoticesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateNoticeInput & { publishedById: string }): Promise<NoticeRecord> {
    return this.prisma.notice.create({
      data: {
        title: input.title,
        body: input.body,
        audience: input.audience,
        blockId: input.blockId,
        floorId: input.floorId,
        isPinned: input.isPinned,
        expiresAt: input.expiresAt,
        publishedById: input.publishedById,
      },
    });
  }

  async findById(id: string): Promise<NoticeRecord | null> {
    return this.prisma.notice.findUnique({ where: { id } });
  }

  async listAll(): Promise<NoticeRecord[]> {
    return this.prisma.notice.findMany({
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    });
  }

  async update(id: string, patch: Partial<NoticeRecord>): Promise<NoticeRecord | null> {
    const existing = await this.prisma.notice.findUnique({ where: { id } });
    if (!existing) return null;
    const data: Prisma.NoticeUncheckedUpdateInput = {};
    if (patch.title !== undefined) data.title = patch.title;
    if (patch.body !== undefined) data.body = patch.body;
    if (patch.audience !== undefined) data.audience = patch.audience;
    if (patch.blockId !== undefined) data.blockId = patch.blockId;
    if (patch.floorId !== undefined) data.floorId = patch.floorId;
    if (patch.isPinned !== undefined) data.isPinned = patch.isPinned;
    if (patch.expiresAt !== undefined) data.expiresAt = patch.expiresAt;
    return this.prisma.notice.update({ where: { id }, data });
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.prisma.notice.deleteMany({ where: { id } });
    return result.count > 0;
  }
}
