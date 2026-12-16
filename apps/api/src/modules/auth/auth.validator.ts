import { z } from "zod";
import {
  displayNameSchema,
  emailSchema,
  passwordSchema,
  phoneSchema,
  roleSchema,
} from "@hms/shared";

/**
 * Request schemas for the auth endpoints. Public registration always lands
 * on the STUDENT role; staff accounts are provisioned by an ADMIN through
 * the users module (later phase), so the service rejects privileged roles
 * here even though the field is accepted for forward compatibility.
 */
export const registerSchema = z.object({
  fullName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema.optional(),
  role: roleSchema.optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  // Optional: the cookie transport (hms_refresh) is the primary source;
  // the body field remains for non-browser clients.
  refreshToken: z.string().min(1, "Refresh token is required").optional(),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

export const logoutSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});
export type LogoutInput = z.infer<typeof logoutSchema>;

export const loginMfaSchema = z.object({
  mfaToken: z.string().min(1),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
});
export type LoginMfaInput = z.infer<typeof loginMfaSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const enableMfaSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
});
export type EnableMfaInput = z.infer<typeof enableMfaSchema>;

export const disableMfaSchema = z.object({
  password: z.string().min(1).max(128),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
});
export type DisableMfaInput = z.infer<typeof disableMfaSchema>;
