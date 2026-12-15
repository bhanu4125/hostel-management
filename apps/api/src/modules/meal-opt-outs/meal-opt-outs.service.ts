import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import {
  assertWithinCutoff,
  calculateRebate,
  dateOnly,
  isWithinCutoff,
  monthRange,
  optOutDeadline,
  rebateForMeal,
  summarizeRebate,
} from "./meal-opt-outs.policy.js";
import type { MealOptOutsRepository } from "./meal-opt-outs.repository.js";
import type {
  Actor,
  MealOptOutRecord,
  RebatePreview,
  RebateSummary,
} from "./meal-opt-outs.types.js";
import type { ListMealOptOutsQuery } from "./meal-opt-outs.validator.js";

export interface CreateMealOptOutCommand {
  studentId: string;
  date: Date;
  mealType: MealType;
  reason: string | null;
}

/**
 * Mess-cut (meal opt-out) service. Students opt out of meals ahead of the
 * per-meal cutoff (see policy); each opt-out earns a fixed per-meal rebate.
 * Cancellations obey the same cutoff — after it, the kitchen has already
 * planned production counts.
 */
export class MealOptOutsService {
  constructor(
    private readonly repository: MealOptOutsRepository,
    private readonly students: StudentLookup,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createOptOut(actor: Actor, input: CreateMealOptOutCommand): Promise<MealOptOutRecord> {
    if (actor.role === "STUDENT" && input.studentId !== actor.id) {
      throw forbidden("Students can only opt out of their own meals");
    }
    const student = await this.students.findUserById(input.studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Only student accounts can opt out of meals");
    }
    if (!student.isActive) throw conflict("Student account is inactive");

    const date = dateOnly(input.date);
    assertWithinCutoff(date, input.mealType, this.now());

    const existing = await this.repository.findByStudentDateMeal(
      input.studentId,
      date,
      input.mealType,
    );
    if (existing) {
      throw conflict("You have already opted out of this meal");
    }
    const record = await this.repository.create({
      studentId: input.studentId,
      date,
      mealType: input.mealType,
      reason: input.reason,
    });
    await this.recordAudit(actor.id, "CREATE", record, {
      studentId: input.studentId,
      date: date.toISOString().slice(0, 10),
      mealType: input.mealType,
      rebateMinor: rebateForMeal(input.mealType),
    });
    return record;
  }

  async cancelOptOut(actor: Actor, id: string): Promise<MealOptOutRecord> {
    const record = await this.repository.findById(id);
    if (!record) throw notFound("Meal opt-out");
    const isOwner = record.studentId === actor.id;
    const isStaff =
      actor.role === "MESS_MANAGER" || actor.role === "WARDEN" || actor.role === "ADMIN";
    if (!isOwner && !isStaff) {
      throw forbidden("Only the student or mess staff can cancel this opt-out");
    }
    assertWithinCutoff(record.date, record.mealType, this.now());
    const deleted = await this.repository.deleteById(id);
    if (!deleted) throw notFound("Meal opt-out");
    await this.recordAudit(actor.id, "DELETE", record, {
      studentId: record.studentId,
      date: record.date.toISOString().slice(0, 10),
      mealType: record.mealType,
    });
    return record;
  }

  async listOptOuts(actor: Actor, query: ListMealOptOutsQuery) {
    const studentId = actor.role === "STUDENT" ? actor.id : query.studentId;
    const { optOuts, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(studentId ? { studentId } : {}),
      ...(query.mealType ? { mealType: query.mealType } : {}),
      ...(query.from ? { from: dateOnly(new Date(query.from)) } : {}),
      ...(query.to ? { to: dateOnly(new Date(query.to)) } : {}),
    });
    return paginate(optOuts, { page: query.page, limit: query.limit, total });
  }

  /** Monthly rebate statement for one student (own record for students). */
  async getRebateSummary(
    actor: Actor,
    studentIdParam: string | undefined,
    month: string,
  ): Promise<RebateSummary> {
    const studentId = studentIdParam ?? actor.id;
    if (actor.role === "STUDENT" && studentId !== actor.id) {
      throw forbidden("Students can only view their own rebate summary");
    }
    const { from, toExclusive } = monthRange(month);
    const entries = await this.repository.listByStudentInRange(studentId, from, toExclusive);
    return summarizeRebate(studentId, month, entries);
  }

  /** Non-persisting rebate preview for a prospective set of meal opt-outs. */
  previewRebate(date: Date, mealTypes: readonly MealType[]): RebatePreview {
    const day = dateOnly(date);
    const now = this.now();
    return {
      date: day.toISOString().slice(0, 10),
      currency: "INR",
      totalRebateMinor: calculateRebate(mealTypes),
      lines: mealTypes.map((mealType) => ({
        mealType,
        rebateMinor: rebateForMeal(mealType),
        deadline: optOutDeadline(day, mealType).toISOString(),
        withinCutoff: isWithinCutoff(day, mealType, now),
      })),
    };
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "DELETE",
    record: MealOptOutRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "MealOptOut",
        entityId: record.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write meal opt-out audit entry", error);
    }
  }
}
