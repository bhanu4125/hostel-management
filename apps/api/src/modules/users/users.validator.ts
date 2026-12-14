import { z } from "zod";
import {
  displayNameSchema,
  emailSchema,
  paginationQuerySchema,
  passwordSchema,
  phoneSchema,
  roleSchema,
} from "@hms/shared";

export const genderSchema = z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]);

/** Admin-provisioned account (any role), unlike public STUDENT registration. */
export const createUserSchema = z.object({
  fullName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema.optional(),
  gender: genderSchema.default("PREFER_NOT_TO_SAY"),
  role: roleSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    fullName: displayNameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    gender: genderSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const assignRoleSchema = z.object({
  role: roleSchema,
});
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;

export const setUserStatusSchema = z.object({
  isActive: z.boolean(),
});
export type SetUserStatusInput = z.infer<typeof setUserStatusSchema>;

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: roleSchema.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
