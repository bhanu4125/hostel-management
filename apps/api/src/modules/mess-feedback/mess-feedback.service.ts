import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import { summarizeFeedback } from "./mess-feedback.aggregate.js";
import type { MealFeedbackRepository } from "./mess-feedback.repository.js";
import type { Actor, FeedbackSummary, MealFeedbackRecord } from "./mess-feedback.types.js";
import type { ListMealFeedbackQuery } from "./mess-feedback.validator.js";

export interface CreateMealFeedbackCommand {
  studentId: string;
  date: Date;
  mealType: MealType;
  rating: number;
  comment: string | null;
}

/** Days after the meal during which the rating may still be edited. */
export const EDIT_WINDOW_DAYS = 7;

/**
 * Meal rating & feedback service. Students rate meals they have eaten
 * (today or earlier, one per student/date/meal); ratings stay editable for
 * a week. Aggregation (per-meal averages, distributions, daily trend) is
 * pure and shared by the summary endpoint.
 */
export class MealFeedbackService {
  constructor(
    private readonly repository: MealFeedbackRepository,
    private readonly students: StudentLookup,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async submitFeedback(
    actor: Actor,
    input: CreateMealFeedbackCommand,
  ): Promise<MealFeedbackRecord> {
    if (actor.role === "STUDENT" && input.studentId !== actor.id) {
      throw forbidden("Students can only rate their own meals");
    }
    const student = await this.students.findUserById(input.studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Only student accounts can rate meals");
    }
    if (!student.isActive) throw conflict("Student account is inactive");

    const date = dateOnly(input.date);
    if (date.getTime() > dateOnly(this.now()).getTime()) {
      throw validationError("You cannot rate a meal that has not happened yet");
    }
    const existing = await this.repository.findByStudentDateMeal(
      input.studentId,
      date,
      input.mealType,
    );
    if (existing) {
      throw conflict("You have already rated this meal — edit your existing rating instead");
    }
    const record = await this.repository.create({ ...input, date });
    await this.recordAudit(actor.id, "CREATE", record, {
      studentId: input.studentId,
      date: date.toISOString().slice(0, 10),
      mealType: input.mealType,
      rating: input.rating,
    });
    return record;
  }

  async updateFeedback(
    actor: Actor,
    id: string,
    patch: { rating?: number | undefined; comment?: string | null | undefined },
  ): Promise<MealFeedbackRecord> {
    const record = await this.repository.findById(id);
    if (!record) throw notFound("Meal feedback");
    if (record.studentId !== actor.id && actor.role !== "ADMIN") {
      throw forbidden("Only the student who wrote this rating can edit it");
    }
    const deadline = new Date(dateOnly(record.date).getTime() + EDIT_WINDOW_DAYS * 86_400_000);
    if (this.now().getTime() > deadline.getTime()) {
      throw conflict("Ratings can only be edited within 7 days of the meal");
    }
    const updated = await this.repository.update(id, {
      ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
      ...(patch.comment !== undefined ? { comment: patch.comment } : {}),
    });
    if (!updated) throw notFound("Meal feedback");
    await this.recordAudit(actor.id, "UPDATE", updated, {
      studentId: record.studentId,
      rating: updated.rating,
    });
    return updated;
  }

  async listFeedback(actor: Actor, query: ListMealFeedbackQuery) {
    const studentId = actor.role === "STUDENT" ? actor.id : query.studentId;
    const { feedback, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(studentId ? { studentId } : {}),
      ...(query.mealType ? { mealType: query.mealType } : {}),
      ...(query.from ? { from: dateOnly(new Date(query.from)) } : {}),
      ...(query.to ? { to: dateOnly(new Date(query.to)) } : {}),
    });
    return paginate(feedback, { page: query.page, limit: query.limit, total });
  }

  /** Aggregated summary over [from, to] inclusive days (default last 30 days incl. today). */
  async getSummary(range: { from?: string; to?: string }): Promise<FeedbackSummary> {
    const to = range.to ? dateOnly(new Date(range.to)) : dateOnly(this.now());
    const from = range.from
      ? dateOnly(new Date(range.from))
      : new Date(to.getTime() - 29 * 86_400_000);
    if (from.getTime() > to.getTime()) {
      throw validationError("from cannot be after to");
    }
    const toExclusive = new Date(to.getTime() + 86_400_000);
    const entries = await this.repository.listInRange(from, toExclusive);
    return summarizeFeedback(entries, {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
    });
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "UPDATE",
    record: MealFeedbackRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "MealFeedback",
        entityId: record.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write meal feedback audit entry", error);
    }
  }
}
