import { z } from "zod";

export const occupancyQuerySchema = z.object({
  refresh: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type OccupancyQuery = z.infer<typeof occupancyQuerySchema>;
