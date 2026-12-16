import { z } from "zod";
import { idParamSchema, idSchema, isoDateSchema, paginationQuerySchema } from "@hms/shared";
const feeInvoiceStatusSchema = z.enum(["UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"]);

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "month must be YYYY-MM");
const semesterSchema = z.string().trim().min(3).max(30);

export const generateInvoiceSchema = z.object({
  studentId: idSchema,
  semester: semesterSchema,
  months: z.number().int().min(1).max(12).default(6),
  rentMinorPerMonth: z.number().int().min(0),
  messMinorPerMonth: z.number().int().min(0).optional(),
  rebateMonth: monthSchema.optional(),
  dueDate: isoDateSchema,
  description: z.string().trim().max(500).nullable().optional(),
});
export type GenerateInvoiceInput = z.infer<typeof generateInvoiceSchema>;

export const generateBatchInvoicesSchema = z.object({
  semester: semesterSchema,
  months: z.number().int().min(1).max(12).default(6),
  rentMinorPerMonth: z.number().int().min(0),
  messMinorPerMonth: z.number().int().min(0).optional(),
  rebateMonth: monthSchema.optional(),
  dueDate: isoDateSchema,
  description: z.string().trim().max(500).nullable().optional(),
});
export type GenerateBatchInvoicesInput = z.infer<typeof generateBatchInvoicesSchema>;

export const listFeeInvoicesQuerySchema = paginationQuerySchema.extend({
  studentId: idSchema.optional(),
  status: feeInvoiceStatusSchema.optional(),
  semester: z.string().trim().max(30).optional(),
});
export type ListFeeInvoicesQuery = z.infer<typeof listFeeInvoicesQuerySchema>;

export const recordPaymentSchema = z.object({
  amountMinor: z.number().int().min(1, "Payment amount must be positive"),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]),
  reference: z.string().trim().max(80).nullable().optional(),
  paidAt: z.string().datetime({ offset: true }).optional(),
});
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export { idParamSchema };
