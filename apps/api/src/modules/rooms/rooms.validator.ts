import { z } from "zod";
import { idSchema, paginationQuerySchema } from "@hms/shared";

export const roomCategorySchema = z.enum(["SINGLE", "DOUBLE", "TRIPLE"]);
export const acTypeSchema = z.enum(["AC", "NON_AC"]);
export const bedStatusSchema = z.enum(["VACANT", "OCCUPIED", "RESERVED", "MAINTENANCE"]);

const roomNumberSchema = z.string().trim().min(1).max(30);
const bedNumberSchema = z.string().trim().min(1).max(20);
const assetTagSchema = z.string().trim().min(1).max(60);

export const createRoomSchema = z.object({
  floorId: idSchema,
  roomNumber: roomNumberSchema,
  category: roomCategorySchema.default("SINGLE"),
  acType: acTypeSchema.default("NON_AC"),
  capacity: z.number().int().positive().max(3).optional(),
  roomType: z.string().trim().min(1).max(40).optional(),
});
export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const updateRoomSchema = z
  .object({
    roomNumber: roomNumberSchema.optional(),
    category: roomCategorySchema.optional(),
    acType: acTypeSchema.optional(),
    capacity: z.number().int().positive().max(3).optional(),
    roomType: z.string().trim().min(1).max(40).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export const createBedSchema = z.object({
  bedNumber: bedNumberSchema,
  label: z.string().trim().min(1).max(120).nullable().optional(),
  assetTag: assetTagSchema.nullable().optional(),
});
export type CreateBedInput = z.infer<typeof createBedSchema>;

export const updateBedSchema = z
  .object({
    bedNumber: bedNumberSchema.optional(),
    label: z.string().trim().min(1).max(120).nullable().optional(),
    assetTag: assetTagSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export type UpdateBedInput = z.infer<typeof updateBedSchema>;

export const setMaintenanceSchema = z.object({
  locked: z.boolean(),
  reason: z.string().trim().min(1).max(500).optional(),
});
export type SetMaintenanceInput = z.infer<typeof setMaintenanceSchema>;

export const setBedStatusSchema = z.object({
  status: z.enum(["VACANT", "RESERVED"]),
});
export type SetBedStatusInput = z.infer<typeof setBedStatusSchema>;

const boolQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const listRoomsQuerySchema = paginationQuerySchema.extend({
  floorId: idSchema.optional(),
  category: roomCategorySchema.optional(),
  acType: acTypeSchema.optional(),
  isActive: boolQuery,
});
export type ListRoomsQuery = z.infer<typeof listRoomsQuerySchema>;

export const listBedsQuerySchema = paginationQuerySchema.extend({
  status: bedStatusSchema.optional(),
  isActive: boolQuery,
});
export type ListBedsQuery = z.infer<typeof listBedsQuerySchema>;

export const roomIdParamSchema = z.object({ roomId: idSchema });
