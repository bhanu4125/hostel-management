import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  CreateMessMenuInput,
  MessMenuListQuery,
  MessMenuListResult,
  MessMenuRecord,
  UpdateMessMenuInput,
} from "./mess-menus.types.js";

/** Persistence port for menu schedule entries (weekly + special-date). */
export interface MessMenusRepository {
  create(input: CreateMessMenuInput): Promise<MessMenuRecord>;
  findById(id: string): Promise<MessMenuRecord | null>;
  list(query: MessMenuListQuery): Promise<MessMenuListResult>;
  listAllActive(): Promise<MessMenuRecord[]>;
  update(id: string, patch: UpdateMessMenuInput): Promise<MessMenuRecord | null>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

export class InMemoryMessMenusRepository implements MessMenusRepository {
  constructor(private readonly menus: Map<string, MessMenuRecord> = new Map()) {}

  async create(input: CreateMessMenuInput): Promise<MessMenuRecord> {
    const now = new Date();
    const menu: MessMenuRecord = {
      id: randomUUID(),
      dayOfWeek: input.dayOfWeek,
      mealType: input.mealType,
      specialDate: input.specialDate ?? null,
      items: input.items,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.menus.set(menu.id, menu);
    return { ...menu };
  }

  async findById(id: string): Promise<MessMenuRecord | null> {
    const menu = this.menus.get(id);
    return menu ? { ...menu } : null;
  }

  async list(query: MessMenuListQuery): Promise<MessMenuListResult> {
    let rows = [...this.menus.values()];
    if (query.dayOfWeek !== undefined) rows = rows.filter((m) => m.dayOfWeek === query.dayOfWeek);
    if (query.mealType) rows = rows.filter((m) => m.mealType === query.mealType);
    if (query.isActive !== undefined) rows = rows.filter((m) => m.isActive === query.isActive);
    rows.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.mealType.localeCompare(b.mealType));
    return {
      menus: paginate(rows, query.page, query.limit).map((m) => ({ ...m })),
      total: rows.length,
    };
  }

  async listAllActive(): Promise<MessMenuRecord[]> {
    return [...this.menus.values()].filter((m) => m.isActive).map((m) => ({ ...m }));
  }

  async update(id: string, patch: UpdateMessMenuInput): Promise<MessMenuRecord | null> {
    const menu = this.menus.get(id);
    if (!menu) return null;
    if (patch.dayOfWeek !== undefined) menu.dayOfWeek = patch.dayOfWeek;
    if (patch.mealType !== undefined) menu.mealType = patch.mealType;
    if (patch.specialDate !== undefined) menu.specialDate = patch.specialDate;
    if (patch.items !== undefined) menu.items = patch.items;
    if (patch.effectiveFrom !== undefined) menu.effectiveFrom = patch.effectiveFrom;
    if (patch.effectiveTo !== undefined) menu.effectiveTo = patch.effectiveTo;
    if (patch.isActive !== undefined) menu.isActive = patch.isActive;
    menu.updatedAt = new Date();
    return { ...menu };
  }
}

export class PrismaMessMenusRepository implements MessMenusRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateMessMenuInput): Promise<MessMenuRecord> {
    return this.prisma.messMenu.create({
      data: {
        dayOfWeek: input.dayOfWeek,
        mealType: input.mealType,
        specialDate: input.specialDate ?? null,
        items: input.items,
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveTo: input.effectiveTo ?? null,
      },
    });
  }

  async findById(id: string): Promise<MessMenuRecord | null> {
    return this.prisma.messMenu.findUnique({ where: { id } });
  }

  async list(query: MessMenuListQuery): Promise<MessMenuListResult> {
    const where: Prisma.MessMenuWhereInput = {};
    if (query.dayOfWeek !== undefined) where.dayOfWeek = query.dayOfWeek;
    if (query.mealType) where.mealType = query.mealType;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    const [menus, total] = await this.prisma.$transaction([
      this.prisma.messMenu.findMany({
        where,
        orderBy: [{ dayOfWeek: "asc" }, { mealType: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.messMenu.count({ where }),
    ]);
    return { menus, total };
  }

  async listAllActive(): Promise<MessMenuRecord[]> {
    return this.prisma.messMenu.findMany({ where: { isActive: true } });
  }

  async update(id: string, patch: UpdateMessMenuInput): Promise<MessMenuRecord | null> {
    const existing = await this.prisma.messMenu.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.messMenu.update({
      where: { id },
      data: {
        ...(patch.dayOfWeek !== undefined ? { dayOfWeek: patch.dayOfWeek } : {}),
        ...(patch.mealType !== undefined ? { mealType: patch.mealType } : {}),
        ...(patch.specialDate !== undefined ? { specialDate: patch.specialDate } : {}),
        ...(patch.items !== undefined ? { items: patch.items } : {}),
        ...(patch.effectiveFrom !== undefined ? { effectiveFrom: patch.effectiveFrom } : {}),
        ...(patch.effectiveTo !== undefined ? { effectiveTo: patch.effectiveTo } : {}),
        ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      },
    });
  }
}
