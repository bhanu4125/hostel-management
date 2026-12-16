import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { CreateFileRecordInput, StoredFileRecord } from "./files.types.js";

/** Persistence port for stored-file metadata (binaries live in FileStorage). */
export interface FilesRepository {
  create(input: CreateFileRecordInput): Promise<StoredFileRecord>;
  findById(id: string): Promise<StoredFileRecord | null>;
  listByOwner(
    ownerId: string,
    page: number,
    limit: number,
  ): Promise<{ files: StoredFileRecord[]; total: number }>;
  listByEntity(entityType: string, entityId: string): Promise<StoredFileRecord[]>;
  listByEntityType(entityType: string): Promise<StoredFileRecord[]>;
  delete(id: string): Promise<boolean>;
}

export class InMemoryFilesRepository implements FilesRepository {
  constructor(private readonly files: Map<string, StoredFileRecord> = new Map()) {}

  async create(input: CreateFileRecordInput): Promise<StoredFileRecord> {
    const record: StoredFileRecord = {
      id: randomUUID(),
      createdAt: new Date(),
      ...input,
    };
    this.files.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<StoredFileRecord | null> {
    const record = this.files.get(id);
    return record ? { ...record } : null;
  }

  async listByOwner(
    ownerId: string,
    page: number,
    limit: number,
  ): Promise<{ files: StoredFileRecord[]; total: number }> {
    const rows = [...this.files.values()]
      .filter((f) => f.ownerId === ownerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (page - 1) * limit;
    return { files: rows.slice(start, start + limit).map((f) => ({ ...f })), total: rows.length };
  }

  async listByEntity(entityType: string, entityId: string): Promise<StoredFileRecord[]> {
    return [...this.files.values()]
      .filter((f) => f.entityType === entityType && f.entityId === entityId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((f) => ({ ...f }));
  }

  async listByEntityType(entityType: string): Promise<StoredFileRecord[]> {
    return [...this.files.values()]
      .filter((f) => f.entityType === entityType)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((f) => ({ ...f }));
  }

  async delete(id: string): Promise<boolean> {
    return this.files.delete(id);
  }
}

export class PrismaFilesRepository implements FilesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateFileRecordInput): Promise<StoredFileRecord> {
    return this.prisma.storedFile.create({ data: input });
  }

  async findById(id: string): Promise<StoredFileRecord | null> {
    return this.prisma.storedFile.findUnique({ where: { id } });
  }

  async listByOwner(
    ownerId: string,
    page: number,
    limit: number,
  ): Promise<{ files: StoredFileRecord[]; total: number }> {
    const [files, total] = await this.prisma.$transaction([
      this.prisma.storedFile.findMany({
        where: { ownerId },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.storedFile.count({ where: { ownerId } }),
    ]);
    return { files, total };
  }

  async listByEntity(entityType: string, entityId: string): Promise<StoredFileRecord[]> {
    return this.prisma.storedFile.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: "asc" },
    });
  }

  async listByEntityType(entityType: string): Promise<StoredFileRecord[]> {
    return this.prisma.storedFile.findMany({
      where: { entityType },
      orderBy: { createdAt: "desc" },
    });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.prisma.storedFile.deleteMany({ where: { id } });
    return result.count > 0;
  }
}
