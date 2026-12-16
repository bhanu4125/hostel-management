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

export const listAuditQuerySchema = paginationQuerySchema
  .extend({
    actorId: idSchema.optional(),
    entity: z.string().trim().min(1).max(80).optional(),
    entityId: z.string().trim().min(1).max(80).optional(),
    action: auditActionSchema.optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  })
  .refine((v) => v.from === undefined || v.to === undefined || v.from <= v.to, {
    message: "from must be before or equal to to",
    path: ["from"],
  });
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
