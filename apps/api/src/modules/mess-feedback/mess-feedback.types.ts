import type { MealType } from "../mess-menus/mess-menus.types.js";

export type { MealType };

export interface MealFeedbackRecord {
  id: string;
  studentId: string;
  date: Date;
  mealType: MealType;
  rating: number;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type MealFeedbackView = MealFeedbackRecord;

export interface MealFeedbackListQuery {
  page: number;
  limit: number;
  studentId?: string;
  mealType?: MealType;
  from?: Date;
  to?: Date;
}

export interface MealFeedbackListResult {
  feedback: MealFeedbackRecord[];
  total: number;
}

export interface MealStats {
  count: number;
  averageRating: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface FeedbackTrendPoint {
  date: string;
  averageRating: number;
  count: number;
}

export interface FeedbackSummary {
  from: string;
  to: string;
  overall: { count: number; averageRating: number };
  byMeal: Record<MealType, MealStats>;
  trend: FeedbackTrendPoint[];
}

export interface Actor {
  id: string;
  role: string;
}
