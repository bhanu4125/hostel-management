import { z } from "zod";
import { idSchema, isoDateSchema, paginationQuerySchema } from "@hms/shared";

export const allocationStatusSchema = z.enum(["ACTIVE", "WAITLISTED", "ENDED", "CANCELLED"]);

export const assignBedSchema = z.object({
  studentId: idSchema,
  bedId: idSchema,
  startDate: isoDateSchema.optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export type AssignBedInput = z.infer<typeof assignBedSchema>;

export const vacateBedSchema = z.object({
  endDate: isoDateSchema.optional(),
});
export type VacateBedInput = z.infer<typeof vacateBedSchema>;

export const transferBedSchema = z.object({
  newBedId: idSchema,
  date: isoDateSchema.optional(),
});
export type TransferBedInput = z.infer<typeof transferBedSchema>;

export const listAllocationsQuerySchema = paginationQuerySchema.extend({
  studentId: idSchema.optional(),
  bedId: idSchema.optional(),
  status: allocationStatusSchema.optional(),
});
export type ListAllocationsQuery = z.infer<typeof listAllocationsQuerySchema>;
