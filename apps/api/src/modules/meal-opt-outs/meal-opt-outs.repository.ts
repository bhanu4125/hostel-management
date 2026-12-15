import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import type {
  MealOptOutListQuery,
  MealOptOutListResult,
  MealOptOutRecord,
} from "./meal-opt-outs.types.js";

/** Persistence port for meal opt-outs (mess cuts). */
export interface MealOptOutsRepository {
  create(input: {
    studentId: string;
    date: Date;
    mealType: MealType;
    reason: string | null;
  }): Promise<MealOptOutRecord>;
  findById(id: string): Promise<MealOptOutRecord | null>;
  findByStudentDateMeal(
    studentId: string,
    date: Date,
    mealType: MealType,
  ): Promise<MealOptOutRecord | null>;
  list(query: MealOptOutListQuery): Promise<MealOptOutListResult>;
  listByStudentInRange(
    studentId: string,
    from: Date,
    toExclusive: Date,
  ): Promise<MealOptOutRecord[]>;
  listByDate(date: Date): Promise<MealOptOutRecord[]>;
  deleteById(id: string): Promise<boolean>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

function sameDay(a: Date, b: Date): boolean {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}

export class InMemoryMealOptOutsRepository implements MealOptOutsRepository {
  constructor(private readonly optOuts: Map<string, MealOptOutRecord> = new Map()) {}

  async create(input: {
    studentId: string;
    date: Date;
    mealType: MealType;
    reason: string | null;
  }): Promise<MealOptOutRecord> {
    const now = new Date();
    const record: MealOptOutRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      date: input.date,
      mealType: input.mealType,
      reason: input.reason,
      createdAt: now,
      updatedAt: now,
    };
    this.optOuts.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<MealOptOutRecord | null> {
    const record = this.optOuts.get(id);
    return record ? { ...record } : null;
  }

  async findByStudentDateMeal(
    studentId: string,
    date: Date,
    mealType: MealType,
  ): Promise<MealOptOutRecord | null> {
    for (const record of this.optOuts.values()) {
      if (
        record.studentId === studentId &&
        record.mealType === mealType &&
        sameDay(record.date, date)
      ) {
        return { ...record };
      }
    }
    return null;
  }

  async list(query: MealOptOutListQuery): Promise<MealOptOutListResult> {
    let rows = [...this.optOuts.values()];
    if (query.studentId) rows = rows.filter((o) => o.studentId === query.studentId);
    if (query.mealType) rows = rows.filter((o) => o.mealType === query.mealType);
    if (query.from) rows = rows.filter((o) => o.date.getTime() >= query.from!.getTime());
    if (query.to) rows = rows.filter((o) => o.date.getTime() <= query.to!.getTime());
    rows.sort((a, b) => a.date.getTime() - b.date.getTime());
    return {
      optOuts: paginate(rows, query.page, query.limit).map((o) => ({ ...o })),
      total: rows.length,
    };
  }

  async listByStudentInRange(
    studentId: string,
    from: Date,
    toExclusive: Date,
  ): Promise<MealOptOutRecord[]> {
    return [...this.optOuts.values()]
      .filter(
        (o) =>
          o.studentId === studentId &&
          o.date.getTime() >= from.getTime() &&
          o.date.getTime() < toExclusive.getTime(),
      )
      .map((o) => ({ ...o }));
  }

  async listByDate(date: Date): Promise<MealOptOutRecord[]> {
    return [...this.optOuts.values()].filter((o) => sameDay(o.date, date)).map((o) => ({ ...o }));
  }

  async deleteById(id: string): Promise<boolean> {
    return this.optOuts.delete(id);
  }
}

export class PrismaMealOptOutsRepository implements MealOptOutsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: {
    studentId: string;
    date: Date;
    mealType: MealType;
    reason: string | null;
  }): Promise<MealOptOutRecord> {
    return this.prisma.mealOptOut.create({
      data: {
        studentId: input.studentId,
        date: input.date,
        mealType: input.mealType,
        reason: input.reason,
      },
    });
  }

  async findById(id: string): Promise<MealOptOutRecord | null> {
    return this.prisma.mealOptOut.findUnique({ where: { id } });
  }

  async findByStudentDateMeal(
    studentId: string,
    date: Date,
    mealType: MealType,
  ): Promise<MealOptOutRecord | null> {
    return this.prisma.mealOptOut.findUnique({
      where: {
        studentId_date_mealType: { studentId, date, mealType },
      },
    });
  }

  async list(query: MealOptOutListQuery): Promise<MealOptOutListResult> {
    const where: Prisma.MealOptOutWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    if (query.mealType) where.mealType = query.mealType;
    if (query.from || query.to) {
      where.date = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }
    const [optOuts, total] = await this.prisma.$transaction([
      this.prisma.mealOptOut.findMany({
        where,
        orderBy: [{ date: "asc" }, { mealType: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.mealOptOut.count({ where }),
    ]);
    return { optOuts, total };
  }

  async listByStudentInRange(
    studentId: string,
    from: Date,
    toExclusive: Date,
  ): Promise<MealOptOutRecord[]> {
    return this.prisma.mealOptOut.findMany({
      where: { studentId, date: { gte: from, lt: toExclusive } },
      orderBy: [{ date: "asc" }, { mealType: "asc" }],
    });
  }

  async listByDate(date: Date): Promise<MealOptOutRecord[]> {
    return this.prisma.mealOptOut.findMany({ where: { date } });
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.prisma.mealOptOut.deleteMany({ where: { id } });
    return result.count > 0;
  }
}
