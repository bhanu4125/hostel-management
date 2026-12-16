import { z } from "zod";
import { idSchema } from "@hms/shared";

export const noticeAudienceSchema = z.enum(["ALL", "BLOCK", "FLOOR"]);

export const createNoticeSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(5).max(5000),
    audience: noticeAudienceSchema.default("ALL"),
    blockId: idSchema.nullable().optional(),
    floorId: idSchema.nullable().optional(),
    isPinned: z.boolean().default(false),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => v.audience !== "BLOCK" || v.blockId != null, {
    message: "blockId is required for BLOCK notices",
    path: ["blockId"],
  })
  .refine((v) => v.audience !== "FLOOR" || v.floorId != null, {
    message: "floorId is required for FLOOR notices",
    path: ["floorId"],
  });
export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;

export const updateNoticeSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    body: z.string().trim().min(5).max(5000).optional(),
    audience: noticeAudienceSchema.optional(),
    blockId: idSchema.nullable().optional(),
    floorId: idSchema.nullable().optional(),
    isPinned: z.boolean().optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateNoticeInput = z.infer<typeof updateNoticeSchema>;

export const noticesFeedQuerySchema = z.object({
  includeExpired: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});
export type NoticesFeedQuery = z.infer<typeof noticesFeedQuerySchema>;
