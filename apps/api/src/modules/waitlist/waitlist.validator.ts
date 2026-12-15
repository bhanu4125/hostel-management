import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";
import { acTypeSchema, roomCategorySchema } from "../rooms/rooms.validator.js";

export const waitlistStatusSchema = z.enum(["WAITING", "PROMOTED", "CANCELLED"]);

export const joinWaitlistSchema = z.object({
  studentId: idSchema.optional(),
  category: roomCategorySchema,
  acType: acTypeSchema.nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export type JoinWaitlistInput = z.infer<typeof joinWaitlistSchema>;

export const promoteBedSchema = z.object({
  bedId: idSchema,
});
export type PromoteBedInput = z.infer<typeof promoteBedSchema>;

export const listWaitlistQuerySchema = paginationQuerySchema.extend({
  status: waitlistStatusSchema.optional(),
  category: roomCategorySchema.optional(),
  studentId: idSchema.optional(),
});
export type ListWaitlistQuery = z.infer<typeof listWaitlistQuerySchema>;
