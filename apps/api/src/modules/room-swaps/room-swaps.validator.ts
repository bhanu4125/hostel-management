import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";

export const roomSwapTypeSchema = z.enum(["MUTUAL", "VACANT"]);
export const roomSwapStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
]);

export const submitRoomSwapSchema = z.object({
  type: roomSwapTypeSchema,
  partnerId: idSchema.nullable().optional(),
  targetBedId: idSchema.nullable().optional(),
  reason: z.string().trim().max(500).nullable().optional(),
});
export type SubmitRoomSwapInput = z.infer<typeof submitRoomSwapSchema>;

export const rejectRoomSwapSchema = z.object({
  reason: z.string().trim().min(1, "A rejection reason is required").max(500),
});
export type RejectRoomSwapInput = z.infer<typeof rejectRoomSwapSchema>;

export const listRoomSwapsQuerySchema = paginationQuerySchema.extend({
  status: roomSwapStatusSchema.optional(),
  type: roomSwapTypeSchema.optional(),
});
export type ListRoomSwapsQuery = z.infer<typeof listRoomSwapsQuerySchema>;
