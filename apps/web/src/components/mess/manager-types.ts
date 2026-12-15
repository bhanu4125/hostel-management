import type { MealType } from "./mess-types";

export interface MessMenuEntryView {
  id: string;
  dayOfWeek: number;
  mealType: MealType;
  specialDate: string | null;
  items: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface MealForecastView {
  mealType: MealType;
  expectedCount: number;
  optOutCount: number;
  menuItems: string | null;
  menuId: string | null;
}

export interface HeadcountView {
  date: string;
  generatedAt: string;
  activeResidents: number;
  onLeaveCount: number;
  meals: MealForecastView[];
}

export interface MealStatsView {
  count: number;
  averageRating: number;
  distribution: Record<string, number>;
}

export interface FeedbackSummaryView {
  from: string;
  to: string;
  overall: { count: number; averageRating: number };
  byMeal: Record<MealType, MealStatsView>;
  trend: { date: string; averageRating: number; count: number }[];
}

export const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
