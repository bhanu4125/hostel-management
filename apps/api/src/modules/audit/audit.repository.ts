import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  AuditListQuery,
  AuditListResult,
  AuditRecord,
  RecordAuditInput,
} from "./audit.types.js";

/**
 * Append-only persistence port: create + list. Immutability is structural —
 * no adapter exposes update or delete, matching the audit trail's purpose.
 */
export interface AuditRepository {
  create(input: RecordAuditInput): Promise<AuditRecord>;
  findById(id: string): Promise<AuditRecord | null>;
  list(query: AuditListQuery): Promise<AuditListResult>;
}

export class InMemoryAuditRepository implements AuditRepository {
  private readonly entries: AuditRecord[] = [];

  async create(input: RecordAuditInput): Promise<AuditRecord> {
    const record: AuditRecord = {
      id: randomUUID(),
      actorId: input.actorId,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      metadata: input.metadata ? structuredClone(input.metadata) : null,
      ipAddress: input.ipAddress ?? null,
      createdAt: new Date(),
    };
    this.entries.push(record);
    return structuredClone(record);
  }

  async findById(id: string): Promise<AuditRecord | null> {
    const entry = this.entries.find((e) => e.id === id);
    return entry ? structuredClone(entry) : null;
  }

  async list(query: AuditListQuery): Promise<AuditListResult> {
    let filtered = [...this.entries];
    if (query.actorId) filtered = filtered.filter((e) => e.actorId === query.actorId);
    if (query.entity) filtered = filtered.filter((e) => e.entity === query.entity);
    if (query.entityId) filtered = filtered.filter((e) => e.entityId === query.entityId);
    if (query.action) filtered = filtered.filter((e) => e.action === query.action);
    if (query.from)
      filtered = filtered.filter((e) => e.createdAt.getTime() >= query.from!.getTime());
    if (query.to) filtered = filtered.filter((e) => e.createdAt.getTime() <= query.to!.getTime());
    filtered.reverse();
    const start = (query.page - 1) * query.limit;
    return {
      entries: filtered.slice(start, start + query.limit).map((e) => structuredClone(e)),
      total: filtered.length,
    };
  }
}

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: RecordAuditInput): Promise<AuditRecord> {
    const record = await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        ...(input.metadata ? { metadata: input.metadata as Prisma.InputJsonValue } : {}),
        ipAddress: input.ipAddress ?? null,
      },
    });
    return { ...record, metadata: record.metadata as Record<string, unknown> | null };
  }

  async findById(id: string): Promise<AuditRecord | null> {
    const entry = await this.prisma.auditLog.findUnique({ where: { id } });
    return entry ? { ...entry, metadata: entry.metadata as Record<string, unknown> | null } : null;
  }

  async list(query: AuditListQuery): Promise<AuditListResult> {
    const where: Prisma.AuditLogWhereInput = {};
    if (query.actorId) where.actorId = query.actorId;
    if (query.entity) where.entity = query.entity;
    if (query.entityId) where.entityId = query.entityId;
    if (query.action) where.action = query.action;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }
    const [entries, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      entries: entries.map((entry) => ({
        ...entry,
        metadata: entry.metadata as Record<string, unknown> | null,
      })),
      total,
    };
  }
}
