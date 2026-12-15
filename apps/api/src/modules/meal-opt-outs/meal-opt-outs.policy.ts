import { validationError } from "../../common/errors.js";
import { MEAL_TYPES, type MealType } from "../mess-menus/mess-menus.types.js";
import type { MealOptOutRecord, RebateSummary } from "./meal-opt-outs.types.js";

/**
 * Mess-cut policy (pure).
 *
 * Meal start times (UTC policy constants) and the advance-notice lead each
 * meal requires: an opt-out (or its cancellation) is accepted only while
 * `now <= deadline`, where deadline = mealStart − lead. Rebates are priced
 * in integer minor units (paise) so money math never touches floats.
 */
export const MEAL_START_UTC: Record<MealType, { hour: number; minute: number }> = {
  BREAKFAST: { hour: 7, minute: 30 },
  LUNCH: { hour: 12, minute: 30 },
  SNACKS: { hour: 16, minute: 30 },
  DINNER: { hour: 19, minute: 30 },
};

export const CUTOFF_LEAD_HOURS: Record<MealType, number> = {
  BREAKFAST: 12,
  LUNCH: 12,
  SNACKS: 8,
  DINNER: 12,
};

/** Per-meal rebate in paise (INR minor units): ₹40 / ₹60 / ₹25 / ₹60. */
export const REBATE_MINOR_BY_MEAL: Record<MealType, number> = {
  BREAKFAST: 4000,
  LUNCH: 6000,
  SNACKS: 2500,
  DINNER: 6000,
};

export function dateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function mealStartAt(date: Date, mealType: MealType): Date {
  const day = dateOnly(date);
  const { hour, minute } = MEAL_START_UTC[mealType];
  return new Date(
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute),
  );
}

export function optOutDeadline(date: Date, mealType: MealType): Date {
  const start = mealStartAt(date, mealType);
  return new Date(start.getTime() - CUTOFF_LEAD_HOURS[mealType] * 3_600_000);
}

export function isWithinCutoff(date: Date, mealType: MealType, now: Date): boolean {
  return now.getTime() <= optOutDeadline(date, mealType).getTime();
}

/** Throws a 422 naming the exact deadline when the cutoff has passed. */
export function assertWithinCutoff(date: Date, mealType: MealType, now: Date): void {
  const deadline = optOutDeadline(date, mealType);
  if (now.getTime() > deadline.getTime()) {
    throw validationError(
      `Opt-out cutoff for ${mealType.toLowerCase()} on ${dateOnly(date).toISOString().slice(0, 10)} was ${deadline.toISOString()}`,
    );
  }
}

export function rebateForMeal(mealType: MealType): number {
  return REBATE_MINOR_BY_MEAL[mealType];
}

export function calculateRebate(mealTypes: readonly MealType[]): number {
  return mealTypes.reduce((sum, meal) => sum + REBATE_MINOR_BY_MEAL[meal], 0);
}

export function monthRange(month: string): { from: Date; toExclusive: Date } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw validationError("month must be formatted YYYY-MM");
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) {
    throw validationError("month must be formatted YYYY-MM with month 01-12");
  }
  return {
    from: new Date(Date.UTC(year, monthIndex, 1)),
    toExclusive: new Date(Date.UTC(year, monthIndex + 1, 1)),
  };
}

export function summarizeRebate(
  studentId: string,
  month: string,
  entries: readonly MealOptOutRecord[],
): RebateSummary {
  const { from, toExclusive } = monthRange(month);
  const countByMeal: Record<MealType, number> = {
    BREAKFAST: 0,
    LUNCH: 0,
    SNACKS: 0,
    DINNER: 0,
  };
  let totalRebateMinor = 0;
  for (const entry of entries) {
    countByMeal[entry.mealType] += 1;
    totalRebateMinor += REBATE_MINOR_BY_MEAL[entry.mealType];
  }
  return {
    studentId,
    month,
    from: from.toISOString().slice(0, 10),
    toExclusive: toExclusive.toISOString().slice(0, 10),
    totalOptOuts: entries.length,
    countByMeal,
    totalRebateMinor,
    currency: "INR",
  };
}

export { MEAL_TYPES };
