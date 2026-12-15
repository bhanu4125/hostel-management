import { z } from "zod";
import { idSchema, isoDateSchema, paginationQuerySchema } from "@hms/shared";
import { mealTypeSchema } from "../mess-menus/mess-menus.validator.js";

export const ratingSchema = z.number().int().min(1).max(5);

export const createMealFeedbackSchema = z.object({
  studentId: idSchema.optional(),
  date: isoDateSchema,
  mealType: mealTypeSchema,
  rating: ratingSchema,
  comment: z.string().trim().max(1000).nullable().optional(),
});
export type CreateMealFeedbackInput = z.infer<typeof createMealFeedbackSchema>;

export const updateMealFeedbackSchema = z
  .object({
    rating: ratingSchema.optional(),
    comment: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateMealFeedbackInput = z.infer<typeof updateMealFeedbackSchema>;

export const listMealFeedbackQuerySchema = paginationQuerySchema.extend({
  studentId: idSchema.optional(),
  mealType: mealTypeSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type ListMealFeedbackQuery = z.infer<typeof listMealFeedbackQuerySchema>;

export const feedbackSummaryQuerySchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type FeedbackSummaryQuery = z.infer<typeof feedbackSummaryQuerySchema>;
