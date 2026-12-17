import { z } from "zod";
import {
  complaintCategorySchema,
  complaintPrioritySchema,
  complaintStatusSchema,
} from "../complaints/complaints.validator.js";

export const exportComplaintsQuerySchema = z.object({
  status: complaintStatusSchema.optional(),
  category: complaintCategorySchema.optional(),
  priority: complaintPrioritySchema.optional(),
});

export type ExportComplaintsQuery = z.infer<typeof exportComplaintsQuerySchema>;
