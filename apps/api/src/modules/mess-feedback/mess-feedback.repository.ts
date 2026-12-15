import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import type {
  MealFeedbackListQuery,
  MealFeedbackListResult,
  MealFeedbackRecord,
} from "./mess-feedback.types.js";

/** Persistence port for meal feedback (one rating per student/date/meal). */
export interface MealFeedbackRepository {
  create(input: {
    studentId: string;
    date: Date;
    mealType: MealType;
    rating: number;
    comment: string | null;
  }): Promise<MealFeedbackRecord>;
  findById(id: string): Promise<MealFeedbackRecord | null>;
  findByStudentDateMeal(
    studentId: string,
    date: Date,
    mealType: MealType,
  ): Promise<MealFeedbackRecord | null>;
  list(query: MealFeedbackListQuery): Promise<MealFeedbackListResult>;
  listInRange(from: Date, toExclusive: Date): Promise<MealFeedbackRecord[]>;
  update(
    id: string,
    patch: { rating?: number; comment?: string | null },
  ): Promise<MealFeedbackRecord | null>;
}

function paginate<T>(rows: T[], page: number, limit: number): T[] {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

function sameDay(a: Date, b: Date): boolean {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}

export class InMemoryMealFeedbackRepository implements MealFeedbackRepository {
  constructor(private readonly feedback: Map<string, MealFeedbackRecord> = new Map()) {}

  async create(input: {
    studentId: string;
    date: Date;
    mealType: MealType;
    rating: number;
    comment: string | null;
  }): Promise<MealFeedbackRecord> {
    const now = new Date();
    const record: MealFeedbackRecord = {
      id: randomUUID(),
      studentId: input.studentId,
      date: input.date,
      mealType: input.mealType,
      rating: input.rating,
      comment: input.comment,
      createdAt: now,
      updatedAt: now,
    };
    this.feedback.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<MealFeedbackRecord | null> {
    const record = this.feedback.get(id);
    return record ? { ...record } : null;
  }

  async findByStudentDateMeal(
    studentId: string,
    date: Date,
    mealType: MealType,
  ): Promise<MealFeedbackRecord | null> {
    for (const record of this.feedback.values()) {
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

  async list(query: MealFeedbackListQuery): Promise<MealFeedbackListResult> {
    let rows = [...this.feedback.values()];
    if (query.studentId) rows = rows.filter((f) => f.studentId === query.studentId);
    if (query.mealType) rows = rows.filter((f) => f.mealType === query.mealType);
    if (query.from) rows = rows.filter((f) => f.date.getTime() >= query.from!.getTime());
    if (query.to) rows = rows.filter((f) => f.date.getTime() <= query.to!.getTime());
    rows.sort((a, b) => b.date.getTime() - a.date.getTime());
    return {
      feedback: paginate(rows, query.page, query.limit).map((f) => ({ ...f })),
      total: rows.length,
    };
  }

  async listInRange(from: Date, toExclusive: Date): Promise<MealFeedbackRecord[]> {
    return [...this.feedback.values()]
      .filter((f) => f.date.getTime() >= from.getTime() && f.date.getTime() < toExclusive.getTime())
      .map((f) => ({ ...f }));
  }

  async update(
    id: string,
    patch: { rating?: number; comment?: string | null },
  ): Promise<MealFeedbackRecord | null> {
    const record = this.feedback.get(id);
    if (!record) return null;
    if (patch.rating !== undefined) record.rating = patch.rating;
    if (patch.comment !== undefined) record.comment = patch.comment;
    record.updatedAt = new Date();
    return { ...record };
  }
}

export class PrismaMealFeedbackRepository implements MealFeedbackRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: {
    studentId: string;
    date: Date;
    mealType: MealType;
    rating: number;
    comment: string | null;
  }): Promise<MealFeedbackRecord> {
    return this.prisma.mealFeedback.create({ data: input });
  }

  async findById(id: string): Promise<MealFeedbackRecord | null> {
    return this.prisma.mealFeedback.findUnique({ where: { id } });
  }

  async findByStudentDateMeal(
    studentId: string,
    date: Date,
    mealType: MealType,
  ): Promise<MealFeedbackRecord | null> {
    return this.prisma.mealFeedback.findUnique({
      where: { studentId_date_mealType: { studentId, date, mealType } },
    });
  }

  async list(query: MealFeedbackListQuery): Promise<MealFeedbackListResult> {
    const where: Prisma.MealFeedbackWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    if (query.mealType) where.mealType = query.mealType;
    if (query.from || query.to) {
      where.date = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }
    const [feedback, total] = await this.prisma.$transaction([
      this.prisma.mealFeedback.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.mealFeedback.count({ where }),
    ]);
    return { feedback, total };
  }

  async listInRange(from: Date, toExclusive: Date): Promise<MealFeedbackRecord[]> {
    return this.prisma.mealFeedback.findMany({
      where: { date: { gte: from, lt: toExclusive } },
      orderBy: [{ date: "asc" }],
    });
  }

  async update(
    id: string,
    patch: { rating?: number; comment?: string | null },
  ): Promise<MealFeedbackRecord | null> {
    const existing = await this.prisma.mealFeedback.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.mealFeedback.update({
      where: { id },
      data: {
        ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
        ...(patch.comment !== undefined ? { comment: patch.comment } : {}),
      },
    });
  }
}
