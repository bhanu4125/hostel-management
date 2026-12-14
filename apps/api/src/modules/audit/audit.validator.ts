import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";

export const auditActionSchema = z.enum([
  "CREATE",
  "UPDATE",
  "DELETE",
  "STATUS_CHANGE",
  "LOGIN",
  "LOGOUT",
  "EXPORT",
]);

export const listAuditQuerySchema = paginationQuerySchema.extend({
  actorId: idSchema.optional(),
  entity: z.string().trim().min(1).max(80).optional(),
  action: auditActionSchema.optional(),
});
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
