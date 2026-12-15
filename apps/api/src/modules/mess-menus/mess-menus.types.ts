export type MealType = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";

export const MEAL_TYPES: readonly MealType[] = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"];

export interface MessMenuRecord {
  id: string;
  dayOfWeek: number;
  mealType: MealType;
  specialDate: Date | null;
  items: string;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type MessMenuView = MessMenuRecord;

export interface MessMenuListQuery {
  page: number;
  limit: number;
  dayOfWeek?: number;
  mealType?: MealType;
  isActive?: boolean;
}

export interface MessMenuListResult {
  menus: MessMenuRecord[];
  total: number;
}

export interface CreateMessMenuInput {
  dayOfWeek: number;
  mealType: MealType;
  specialDate?: Date | null;
  items: string;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
}

export interface UpdateMessMenuInput {
  dayOfWeek?: number;
  mealType?: MealType;
  specialDate?: Date | null;
  items?: string;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
  isActive?: boolean;
}

export interface ResolvedDayMenu {
  date: string;
  dayOfWeek: number;
  meals: { mealType: MealType; items: string | null; menuId: string | null }[];
}

export type WeeklyMenu = ResolvedDayMenu[];
