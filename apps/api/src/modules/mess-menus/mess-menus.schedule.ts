import { validationError } from "../../common/errors.js";
import {
  MEAL_TYPES,
  type MealType,
  type MessMenuRecord,
  type ResolvedDayMenu,
  type WeeklyMenu,
} from "./mess-menus.types.js";

/**
 * Pure menu-scheduling logic.
 *
 * Two entry kinds share one table:
 *  - weekly entries recur on a `dayOfWeek` (0=Sunday … 6=Saturday) inside an
 *    optional effective range;
 *  - special-date entries apply to one calendar date and override the
 *    weekly entry for that date/meal.
 * Resolution per (date, meal): special-date entries first, then the weekly
 * entry with the latest `effectiveFrom` (then latest created) whose range
 * covers the date.
 */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function validateEffectiveRange(from: Date | null, to: Date | null): void {
  if (from && to && from.getTime() > to.getTime()) {
    throw validationError("effectiveFrom cannot be after effectiveTo");
  }
}

export function rangesOverlap(
  aFrom: Date | null,
  aTo: Date | null,
  bFrom: Date | null,
  bTo: Date | null,
): boolean {
  const aStart = aFrom ? dayKey(aFrom) : "";
  const aEnd = aTo ? dayKey(aTo) : "9999-12-31";
  const bStart = bFrom ? dayKey(bFrom) : "";
  const bEnd = bTo ? dayKey(bTo) : "9999-12-31";
  return aStart <= bEnd && bStart <= aEnd;
}

export function rangeCovers(entry: MessMenuRecord, date: Date): boolean {
  const key = dayKey(date);
  if (entry.effectiveFrom && key < dayKey(entry.effectiveFrom)) return false;
  if (entry.effectiveTo && key > dayKey(entry.effectiveTo)) return false;
  return true;
}

export function entryAppliesOn(entry: MessMenuRecord, date: Date): boolean {
  if (!entry.isActive) return false;
  if (entry.specialDate) return dayKey(entry.specialDate) === dayKey(date);
  return entry.dayOfWeek === date.getUTCDay() && rangeCovers(entry, date);
}

/**
 * Finds an existing active entry that would collide with the candidate:
 * same special date + meal, or same weekday + meal with overlapping ranges.
 */
export function findScheduleConflict(
  entries: readonly MessMenuRecord[],
  candidate: Pick<
    MessMenuRecord,
    "dayOfWeek" | "mealType" | "specialDate" | "effectiveFrom" | "effectiveTo"
  >,
  excludeId?: string,
): MessMenuRecord | null {
  for (const entry of entries) {
    if (!entry.isActive || entry.id === excludeId) continue;
    if (entry.mealType !== candidate.mealType) continue;
    if (candidate.specialDate) {
      if (entry.specialDate && dayKey(entry.specialDate) === dayKey(candidate.specialDate)) {
        return entry;
      }
      continue;
    }
    if (entry.specialDate) continue;
    if (entry.dayOfWeek !== candidate.dayOfWeek) continue;
    if (
      rangesOverlap(
        entry.effectiveFrom,
        entry.effectiveTo,
        candidate.effectiveFrom,
        candidate.effectiveTo,
      )
    ) {
      return entry;
    }
  }
  return null;
}

function comparePriority(a: MessMenuRecord, b: MessMenuRecord): number {
  // Special-date entries outrank weekly ones.
  const aSpecial = a.specialDate ? 1 : 0;
  const bSpecial = b.specialDate ? 1 : 0;
  if (aSpecial !== bSpecial) return bSpecial - aSpecial;
  const aFrom = a.effectiveFrom ? a.effectiveFrom.getTime() : Number.NEGATIVE_INFINITY;
  const bFrom = b.effectiveFrom ? b.effectiveFrom.getTime() : Number.NEGATIVE_INFINITY;
  if (aFrom !== bFrom) return bFrom - aFrom;
  return b.createdAt.getTime() - a.createdAt.getTime();
}

export function resolveDayMenu(entries: readonly MessMenuRecord[], date: Date): ResolvedDayMenu {
  const meals = MEAL_TYPES.map((mealType: MealType) => {
    const candidates = entries
      .filter((entry) => entry.mealType === mealType && entryAppliesOn(entry, date))
      .sort(comparePriority);
    const winner = candidates[0] ?? null;
    return {
      mealType,
      items: winner?.items ?? null,
      menuId: winner?.id ?? null,
    };
  });
  return { date: dayKey(date), dayOfWeek: date.getUTCDay(), meals };
}

export function buildWeeklyMenu(entries: readonly MessMenuRecord[], weekStart: Date): WeeklyMenu {
  const days: WeeklyMenu = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(weekStart.getTime() + i * 86_400_000);
    days.push(resolveDayMenu(entries, date));
  }
  return days;
}
