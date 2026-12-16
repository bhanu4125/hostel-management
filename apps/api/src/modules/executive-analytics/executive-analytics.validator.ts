import { z } from "zod";

export const executiveOverviewQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
  refresh: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});
export type ExecutiveOverviewQuery = z.infer<typeof executiveOverviewQuerySchema>;
