import type { MealType } from "../mess-menus/mess-menus.types.js";

export interface MealForecast {
  mealType: MealType;
  expectedCount: number;
  optOutCount: number;
  menuItems: string | null;
  menuId: string | null;
}

export interface HeadcountForecast {
  date: string;
  generatedAt: string;
  activeResidents: number;
  onLeaveCount: number;
  meals: MealForecast[];
}

/** Flat per-day snapshot the pure forecast math runs over. */
export interface HeadcountSnapshot {
  activeStudentIds: string[];
  leaveStudentIds: string[];
  optOutStudentIdsByMeal: Record<MealType, string[]>;
  menuByMeal: Record<MealType, { items: string; menuId: string } | null>;
}
