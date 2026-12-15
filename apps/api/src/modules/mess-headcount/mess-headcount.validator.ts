import { z } from "zod";
import { isoDateSchema } from "@hms/shared";

export const headcountQuerySchema = z.object({
  date: isoDateSchema,
});
export type HeadcountQuery = z.infer<typeof headcountQuerySchema>;
