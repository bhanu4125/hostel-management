import { z } from "zod";
import { idParamSchema, isoDateSchema, paginationQuerySchema } from "@hms/shared";

export const mealTypeSchema = z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]);

const itemsSchema = z.string().trim().min(1, "Menu items are required").max(2000);
const dateOrNull = isoDateSchema.nullable().optional();

export const createMessMenuSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6).optional(),
    mealType: mealTypeSchema,
    specialDate: dateOrNull,
    items: itemsSchema,
    effectiveFrom: dateOrNull,
    effectiveTo: dateOrNull,
  })
  .refine((v) => v.dayOfWeek !== undefined || v.specialDate != null, {
    message: "Provide dayOfWeek (weekly menu) or specialDate (one-off menu)",
    path: ["dayOfWeek"],
  });
export type CreateMessMenuInput = z.infer<typeof createMessMenuSchema>;

export const updateMessMenuSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6).optional(),
    mealType: mealTypeSchema.optional(),
    specialDate: dateOrNull,
    items: itemsSchema.optional(),
    effectiveFrom: dateOrNull,
    effectiveTo: dateOrNull,
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateMessMenuInput = z.infer<typeof updateMessMenuSchema>;

const boolQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const listMessMenusQuerySchema = paginationQuerySchema.extend({
  dayOfWeek: z.coerce.number().int().min(0).max(6).optional(),
  mealType: mealTypeSchema.optional(),
  isActive: boolQuery,
});
export type ListMessMenusQuery = z.infer<typeof listMessMenusQuerySchema>;

export const weeklyMenuQuerySchema = z.object({
  weekStart: isoDateSchema,
});
export type WeeklyMenuQuery = z.infer<typeof weeklyMenuQuerySchema>;

export const dayMenuQuerySchema = z.object({
  date: isoDateSchema,
});
export type DayMenuQuery = z.infer<typeof dayMenuQuerySchema>;

export { idParamSchema };
