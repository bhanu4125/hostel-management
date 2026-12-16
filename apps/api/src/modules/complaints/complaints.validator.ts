import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";

export const complaintCategorySchema = z.enum([
  "ELECTRICAL",
  "PLUMBING",
  "HOUSEKEEPING",
  "FURNITURE",
  "INTERNET",
  "CLEANLINESS",
  "MESS",
  "NOISE",
  "OTHER",
]);
export const complaintStatusSchema = z.enum([
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
]);
export const complaintPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);

export const createComplaintSchema = z.object({
  studentId: idSchema.optional(),
  roomId: idSchema.nullable().optional(),
  blockId: idSchema.nullable().optional(),
  category: complaintCategorySchema,
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
  priority: complaintPrioritySchema.default("MEDIUM"),
});
export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;

export const updateComplaintSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(5).max(2000).optional(),
    priority: complaintPrioritySchema.optional(),
    category: complaintCategorySchema.optional(),
    roomId: idSchema.nullable().optional(),
    blockId: idSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateComplaintInput = z.infer<typeof updateComplaintSchema>;

export const assignComplaintSchema = z.object({
  assignedToId: idSchema,
});
export type AssignComplaintInput = z.infer<typeof assignComplaintSchema>;

export const attachmentParamsSchema = z.object({
  id: idSchema,
  fileId: idSchema,
});
export type AttachmentParams = z.infer<typeof attachmentParamsSchema>;

export const resolveComplaintSchema = z.object({
  resolutionNotes: z.string().trim().min(3, "Resolution notes are required").max(2000),
});
export type ResolveComplaintInput = z.infer<typeof resolveComplaintSchema>;

export const listComplaintsQuerySchema = paginationQuerySchema.extend({
  studentId: idSchema.optional(),
  roomId: idSchema.optional(),
  blockId: idSchema.optional(),
  category: complaintCategorySchema.optional(),
  status: complaintStatusSchema.optional(),
  priority: complaintPrioritySchema.optional(),
  assignedToId: idSchema.optional(),
});
export type ListComplaintsQuery = z.infer<typeof listComplaintsQuerySchema>;
