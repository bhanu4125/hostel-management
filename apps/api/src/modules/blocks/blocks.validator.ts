import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";

export const blockNameSchema = z.string().trim().min(1, "Block name is required").max(80);

export const createBlockSchema = z.object({
  name: blockNameSchema,
  description: z.string().trim().max(500).nullable().optional(),
});
export type CreateBlockInput = z.infer<typeof createBlockSchema>;

export const updateBlockSchema = z
  .object({
    name: blockNameSchema.optional(),
    description: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateBlockInput = z.infer<typeof updateBlockSchema>;

export const floorNumberSchema = z
  .number()
  .int("Floor number must be an integer")
  .min(-2, "Floor number cannot be below -2")
  .max(100, "Floor number cannot exceed 100");

export const createFloorSchema = z.object({
  floorNumber: floorNumberSchema,
  name: z.string().trim().min(1).max(80).nullable().optional(),
});
export type CreateFloorInput = z.infer<typeof createFloorSchema>;

export const updateFloorSchema = z
  .object({
    floorNumber: floorNumberSchema.optional(),
    name: z.string().trim().min(1).max(80).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateFloorInput = z.infer<typeof updateFloorSchema>;

export const listBlocksQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListBlocksQuery = z.infer<typeof listBlocksQuerySchema>;

export const listFloorsQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListFloorsQuery = z.infer<typeof listFloorsQuerySchema>;

export const blockIdParamSchema = z.object({ blockId: idSchema });
export const floorIdParamSchema = z.object({ id: idSchema });
