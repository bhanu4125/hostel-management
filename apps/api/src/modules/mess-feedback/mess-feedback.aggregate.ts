import { MEAL_TYPES, type MealType } from "../mess-menus/mess-menus.types.js";
import type { FeedbackSummary, MealFeedbackRecord, MealStats } from "./mess-feedback.types.js";

/**
 * Pure feedback aggregation: per-meal counts/averages/distributions plus a
 * per-day trend. Averages are rounded to one decimal; an empty bucket
 * averages to 0 (never NaN).
 */
function emptyStats(): MealStats {
  return { count: 0, averageRating: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function summarizeFeedback(
  entries: readonly MealFeedbackRecord[],
  range: { from: string; to: string },
): FeedbackSummary {
  const byMeal: Record<MealType, MealStats> = {
    BREAKFAST: emptyStats(),
    LUNCH: emptyStats(),
    SNACKS: emptyStats(),
    DINNER: emptyStats(),
  };
  const sums: Record<MealType, number> = { BREAKFAST: 0, LUNCH: 0, SNACKS: 0, DINNER: 0 };
  const byDay = new Map<string, { sum: number; count: number }>();

  for (const entry of entries) {
    const stats = byMeal[entry.mealType];
    stats.count += 1;
    sums[entry.mealType] += entry.rating;
    const bucket = entry.rating as 1 | 2 | 3 | 4 | 5;
    if (bucket >= 1 && bucket <= 5) stats.distribution[bucket] += 1;

    const day = entry.date.toISOString().slice(0, 10);
    const existing = byDay.get(day) ?? { sum: 0, count: 0 };
    existing.sum += entry.rating;
    existing.count += 1;
    byDay.set(day, existing);
  }

  for (const meal of MEAL_TYPES) {
    const stats = byMeal[meal];
    stats.averageRating = stats.count > 0 ? round1(sums[meal] / stats.count) : 0;
  }

  const overallCount = entries.length;
  const overallSum = entries.reduce((acc, e) => acc + e.rating, 0);

  return {
    from: range.from,
    to: range.to,
    overall: {
      count: overallCount,
      averageRating: overallCount > 0 ? round1(overallSum / overallCount) : 0,
    },
    byMeal,
    trend: [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { sum, count }]) => ({
        date,
        averageRating: round1(sum / count),
        count,
      })),
  };
}
