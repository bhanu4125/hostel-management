import { paginate } from "@hms/shared";
import { conflict, notFound } from "../../common/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { MessMenusRepository } from "./mess-menus.repository.js";
import {
  buildWeeklyMenu,
  findScheduleConflict,
  parseDateOnly,
  resolveDayMenu,
  validateEffectiveRange,
} from "./mess-menus.schedule.js";
import type {
  CreateMessMenuInput,
  MessMenuRecord,
  ResolvedDayMenu,
  UpdateMessMenuInput,
  WeeklyMenu,
} from "./mess-menus.types.js";
import type { ListMessMenusQuery } from "./mess-menus.validator.js";

export interface Actor {
  id: string;
  role: string;
}

/**
 * Menu scheduler service. Weekly entries recur by weekday inside an
 * effective range; special-date entries override the weekly menu for one
 * day. Overlapping active entries for the same weekday/meal (or the same
 * special date/meal) are rejected so resolution is never ambiguous beyond
 * the documented priority rules.
 */
export class MessMenusService {
  constructor(
    private readonly repository: MessMenusRepository,
    private readonly audit?: Pick<AuditService, "record">,
  ) {}

  async createMenu(actor: Actor, input: CreateMessMenuInput): Promise<MessMenuRecord> {
    const specialDate = input.specialDate ?? null;
    const dayOfWeek = specialDate ? specialDate.getUTCDay() : input.dayOfWeek;
    const effectiveFrom = input.effectiveFrom ?? null;
    const effectiveTo = input.effectiveTo ?? null;
    validateEffectiveRange(effectiveFrom, effectiveTo);

    const existing = await this.repository.listAllActive();
    const clash = findScheduleConflict(existing, {
      dayOfWeek,
      mealType: input.mealType,
      specialDate,
      effectiveFrom,
      effectiveTo,
    });
    if (clash) {
      throw conflict(
        specialDate
          ? `A menu already exists for ${specialDate.toISOString().slice(0, 10)} ${input.mealType.toLowerCase()}`
          : `A menu already covers weekday ${dayOfWeek} ${input.mealType.toLowerCase()} for an overlapping period`,
      );
    }

    const menu = await this.repository.create({
      dayOfWeek,
      mealType: input.mealType,
      specialDate,
      items: input.items,
      effectiveFrom,
      effectiveTo,
    });
    await this.recordAudit(actor.id, "CREATE", menu, {
      mealType: menu.mealType,
      dayOfWeek: menu.dayOfWeek,
      specialDate: menu.specialDate?.toISOString() ?? null,
    });
    return menu;
  }

  async listMenus(query: ListMessMenusQuery) {
    const { menus, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(query.dayOfWeek !== undefined ? { dayOfWeek: query.dayOfWeek } : {}),
      ...(query.mealType ? { mealType: query.mealType } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    });
    return paginate(menus, { page: query.page, limit: query.limit, total });
  }

  async getMenu(id: string): Promise<MessMenuRecord> {
    const menu = await this.repository.findById(id);
    if (!menu) throw notFound("Mess menu");
    return menu;
  }

  async updateMenu(actor: Actor, id: string, input: UpdateMessMenuInput): Promise<MessMenuRecord> {
    const existing = await this.getMenu(id);
    const specialDate = input.specialDate !== undefined ? input.specialDate : existing.specialDate;
    const dayOfWeek =
      input.dayOfWeek ?? (specialDate ? specialDate.getUTCDay() : existing.dayOfWeek);
    const effectiveFrom =
      input.effectiveFrom !== undefined ? input.effectiveFrom : existing.effectiveFrom;
    const effectiveTo = input.effectiveTo !== undefined ? input.effectiveTo : existing.effectiveTo;
    validateEffectiveRange(effectiveFrom, effectiveTo);

    if (existing.isActive || input.isActive) {
      const clash = findScheduleConflict(
        await this.repository.listAllActive(),
        {
          dayOfWeek,
          mealType: input.mealType ?? existing.mealType,
          specialDate,
          effectiveFrom,
          effectiveTo,
        },
        id,
      );
      if (clash) throw conflict("Another menu already covers this slot for an overlapping period");
    }

    const updated = await this.repository.update(id, {
      ...(input.dayOfWeek !== undefined ? { dayOfWeek } : {}),
      ...(specialDate !== existing.specialDate ? { specialDate, dayOfWeek } : {}),
      ...(input.mealType !== undefined ? { mealType: input.mealType } : {}),
      ...(input.items !== undefined ? { items: input.items } : {}),
      ...(input.effectiveFrom !== undefined ? { effectiveFrom: input.effectiveFrom } : {}),
      ...(input.effectiveTo !== undefined ? { effectiveTo: input.effectiveTo } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    if (!updated) throw notFound("Mess menu");
    await this.recordAudit(actor.id, "UPDATE", updated, { mealType: updated.mealType });
    return updated;
  }

  /** Soft delete: deactivates the entry so resolution falls back to other entries. */
  async deactivateMenu(actor: Actor, id: string): Promise<MessMenuRecord> {
    const existing = await this.getMenu(id);
    if (!existing.isActive) throw conflict("Menu entry is already inactive");
    const updated = await this.repository.update(id, { isActive: false });
    if (!updated) throw notFound("Mess menu");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, { toStatus: "INACTIVE" });
    return updated;
  }

  async getDayMenu(date: string): Promise<ResolvedDayMenu> {
    const entries = await this.repository.listAllActive();
    return resolveDayMenu(entries, parseDateOnly(date));
  }

  async getWeeklyMenu(weekStart: string): Promise<WeeklyMenu> {
    const entries = await this.repository.listAllActive();
    return buildWeeklyMenu(entries, parseDateOnly(weekStart));
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "UPDATE" | "STATUS_CHANGE",
    menu: MessMenuRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({ actorId, action, entity: "MessMenu", entityId: menu.id, metadata });
    } catch (error) {
      console.error("Failed to write mess menu audit entry", error);
    }
  }
}
