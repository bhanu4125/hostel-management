import { z } from "zod";
import { ROLES } from "./rbac.js";

/**
 * Base Zod schemas reused across API validators and web forms.
 * Domain modules extend these instead of re-defining primitives.
 */

export const roleSchema = z.enum(ROLES);
export type RoleInput = z.infer<typeof roleSchema>;

export const idSchema = z.string().uuid("Expected a UUID id");
export type IdInput = z.infer<typeof idSchema>;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);
export type EmailInput = z.infer<typeof emailSchema>;

/**
 * Password policy: at least 10 characters with upper, lower, digit and a
 * symbol. Kept deliberately modest so legitimate passphrases are not rejected.
 */
export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password is too long")
  .regex(/[a-z]/, "Password needs a lowercase letter")
  .regex(/[A-Z]/, "Password needs an uppercase letter")
  .regex(/[0-9]/, "Password needs a digit")
  .regex(/[^A-Za-z0-9]/, "Password needs a symbol");
export type PasswordInput = z.infer<typeof passwordSchema>;

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Name is too short")
  .max(80, "Name is too long");
export type DisplayNameInput = z.infer<typeof displayNameSchema>;

/** Loose international phone: optional +, 7–15 digits, spaces/hyphens allowed. */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{6,18}[0-9]$/, "Enter a valid phone number")
  .max(20);
export type PhoneInput = z.infer<typeof phoneSchema>;

/** ISO calendar date (`YYYY-MM-DD`) as sent by date inputs. */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    message: "Enter a valid calendar date",
  });
export type IsoDateInput = z.infer<typeof isoDateSchema>;

/**
 * Shared pagination + sorting query. Query strings arrive as strings, so the
 * numeric fields coerce; `limit` is capped to keep list endpoints cheap.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().min(1).max(60).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const idParamSchema = z.object({
  id: idSchema,
});
export type IdParam = z.infer<typeof idParamSchema>;
