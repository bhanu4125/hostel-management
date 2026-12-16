import { z } from "zod";
import { idSchema, isoDateSchema } from "@hms/shared";

export const attendanceStatusSchema = z.enum(["PRESENT", "ON_LEAVE", "ABSENT"]);

export const recordBatchSchema = z.object({
  date: isoDateSchema,
  floorId: idSchema,
  entries: z
    .array(
      z.object({
        studentId: idSchema,
        status: attendanceStatusSchema,
        remarks: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .min(1)
    .max(500),
});
export type RecordBatchInput = z.infer<typeof recordBatchSchema>;

export const rollcallListQuerySchema = z.object({
  date: isoDateSchema,
  floorId: idSchema.optional(),
});
export type RollcallListQuery = z.infer<typeof rollcallListQuerySchema>;

export const rollcallSummaryQuerySchema = z.object({
  date: isoDateSchema,
  floorId: idSchema.optional(),
});
export type RollcallSummaryQuery = z.infer<typeof rollcallSummaryQuerySchema>;
