import { z } from "zod";
import { idSchema, isoDateSchema, paginationQuerySchema } from "@hms/shared";
import { mealTypeSchema } from "../mess-menus/mess-menus.validator.js";

export const createMealOptOutSchema = z.object({
  studentId: idSchema.optional(),
  date: isoDateSchema,
  mealType: mealTypeSchema,
  reason: z.string().trim().max(500).nullable().optional(),
});
export type CreateMealOptOutInput = z.infer<typeof createMealOptOutSchema>;

export const listMealOptOutsQuerySchema = paginationQuerySchema.extend({
  studentId: idSchema.optional(),
  mealType: mealTypeSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type ListMealOptOutsQuery = z.infer<typeof listMealOptOutsQuerySchema>;

export const rebateSummaryQuerySchema = z.object({
  studentId: idSchema.optional(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "month must be YYYY-MM"),
});
export type RebateSummaryQuery = z.infer<typeof rebateSummaryQuerySchema>;

export const rebatePreviewSchema = z.object({
  date: isoDateSchema,
  mealTypes: z
    .array(mealTypeSchema)
    .min(1)
    .max(4)
    .refine((arr) => new Set(arr).size === arr.length, { message: "mealTypes must be unique" }),
});
export type RebatePreviewInput = z.infer<typeof rebatePreviewSchema>;
