export type MealType = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";

export const MEAL_TYPES: readonly MealType[] = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"];

export const MEAL_LABELS: Record<MealType, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  SNACKS: "Snacks",
  DINNER: "Dinner",
};

/**
 * Per-meal rebate in paise. Mirrors the API policy
 * (`meal-opt-outs.policy.ts`) for instant previews — the server remains
 * authoritative and recomputes every amount.
 */
export const REBATE_MINOR_BY_MEAL: Record<MealType, number> = {
  BREAKFAST: 4000,
  LUNCH: 6000,
  SNACKS: 2500,
  DINNER: 6000,
};

export function previewRebateMinor(mealTypes: readonly MealType[]): number {
  return mealTypes.reduce((sum, meal) => sum + REBATE_MINOR_BY_MEAL[meal], 0);
}

export function formatINR(minor: number): string {
  return `₹${(minor / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export interface ResolvedMeal {
  mealType: MealType;
  items: string | null;
  menuId: string | null;
}

export interface ResolvedDayMenu {
  date: string;
  dayOfWeek: number;
  meals: ResolvedMeal[];
}

export interface MealOptOutView {
  id: string;
  studentId: string;
  date: string;
  mealType: MealType;
  reason: string | null;
}

export interface RebateSummary {
  studentId: string;
  month: string;
  totalOptOuts: number;
  countByMeal: Record<MealType, number>;
  totalRebateMinor: number;
  currency: "INR";
}

export interface CalendarDay {
  date: string;
  label: string;
  isPast: boolean;
  meals: { mealType: MealType; optedOut: boolean }[];
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

/** Monday (ISO week start) of the week containing `iso`. */
export function mondayOfISO(iso: string): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  const day = d.getUTCDay(); // 0 Sun … 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysISO(iso, diff);
}

export function buildCalendarDays(
  weekStart: string,
  optOuts: readonly MealOptOutView[],
  today: string,
): CalendarDay[] {
  const optedOutKey = new Set(optOuts.map((o) => `${o.date}:${o.mealType}`));
  const weekdayNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(weekStart, i);
    const parsed = new Date(`${date}T00:00:00.000Z`);
    return {
      date,
      label: `${weekdayNames[parsed.getUTCDay()]} ${date.slice(8)}`,
      isPast: date < today,
      meals: MEAL_TYPES.map((mealType) => ({
        mealType,
        optedOut: optedOutKey.has(`${date}:${mealType}`),
      })),
    };
  });
}
