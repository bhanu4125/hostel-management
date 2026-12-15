import type { MealType } from "../mess-menus/mess-menus.types.js";

export type { MealType };

export interface MealOptOutRecord {
  id: string;
  studentId: string;
  date: Date;
  mealType: MealType;
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type MealOptOutView = MealOptOutRecord;

export interface MealOptOutListQuery {
  page: number;
  limit: number;
  studentId?: string;
  mealType?: MealType;
  from?: Date;
  to?: Date;
}

export interface MealOptOutListResult {
  optOuts: MealOptOutRecord[];
  total: number;
}

export interface RebateSummary {
  studentId: string;
  month: string;
  from: string;
  toExclusive: string;
  totalOptOuts: number;
  countByMeal: Record<MealType, number>;
  totalRebateMinor: number;
  currency: "INR";
}

export interface RebatePreview {
  date: string;
  currency: "INR";
  totalRebateMinor: number;
  lines: {
    mealType: MealType;
    rebateMinor: number;
    deadline: string;
    withinCutoff: boolean;
  }[];
}

export interface Actor {
  id: string;
  role: string;
}
