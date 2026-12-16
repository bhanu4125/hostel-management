import { z } from "zod";
import { idSchema, paginationQuerySchema, phoneSchema } from "@hms/shared";

export const visitorStatusSchema = z.enum(["EXPECTED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"]);
export const idProofTypeSchema = z.enum([
  "AADHAAR",
  "PASSPORT",
  "DRIVING_LICENSE",
  "VOTER_ID",
  "OTHER",
]);

const idProofNumberSchema = z.string().trim().min(4).max(30);

export const createVisitorSchema = z.object({
  hostId: idSchema.optional(),
  visitorName: z.string().trim().min(2).max(80),
  phone: phoneSchema.nullable().optional(),
  purpose: z.string().trim().max(200).nullable().optional(),
  expectedAt: z.string().datetime({ offset: true }).nullable().optional(),
  idProofType: idProofTypeSchema.nullable().optional(),
  idProofNumber: idProofNumberSchema.nullable().optional(),
});
export type CreateVisitorInput = z.infer<typeof createVisitorSchema>;

export const checkInVisitorSchema = z.object({
  idProofType: idProofTypeSchema.nullable().optional(),
  idProofNumber: idProofNumberSchema.nullable().optional(),
});
export type CheckInVisitorInput = z.infer<typeof checkInVisitorSchema>;

export const listVisitorsQuerySchema = paginationQuerySchema.extend({
  hostId: idSchema.optional(),
  status: visitorStatusSchema.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});
export type ListVisitorsQuery = z.infer<typeof listVisitorsQuerySchema>;

export const hostSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
});
export type HostSearchQuery = z.infer<typeof hostSearchQuerySchema>;
