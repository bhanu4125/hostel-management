import { z } from "zod";
import { idSchema } from "@hms/shared";

export const userIdParamSchema = z.object({ userId: idSchema });
export type UserIdParam = z.infer<typeof userIdParamSchema>;

export const uploadFileBodySchema = z.object({
  entityType: z.string().trim().min(1).max(64).optional(),
  entityId: z.string().trim().min(1).max(128).optional(),
});
export type UploadFileBody = z.infer<typeof uploadFileBodySchema>;

export const listByEntityQuerySchema = z.object({
  entityType: z.string().trim().min(1).max(64),
  entityId: z.string().trim().min(1).max(128),
});
export type ListByEntityQuery = z.infer<typeof listByEntityQuerySchema>;
