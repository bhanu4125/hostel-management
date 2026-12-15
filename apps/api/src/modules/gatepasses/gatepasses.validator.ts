import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";

export const gatePassTypeSchema = z.enum(["DAY_OUTING", "OVERNIGHT", "HOME_LEAVE"]);
export const gatePassStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "USED",
  "EXPIRED",
  "CANCELLED",
]);

export const createGatePassSchema = z.object({
  studentId: idSchema.optional(),
  type: gatePassTypeSchema.default("DAY_OUTING"),
  reason: z.string().trim().min(3, "Reason must be at least 3 characters").max(500),
  destination: z.string().trim().min(1).max(200).nullable().optional(),
  exitAt: z.string().datetime({ offset: true }),
  expectedReturnAt: z.string().datetime({ offset: true }),
});
export type CreateGatePassInput = z.infer<typeof createGatePassSchema>;

export const listGatePassesQuerySchema = paginationQuerySchema.extend({
  studentId: idSchema.optional(),
  status: gatePassStatusSchema.optional(),
  type: gatePassTypeSchema.optional(),
});
export type ListGatePassesQuery = z.infer<typeof listGatePassesQuerySchema>;
