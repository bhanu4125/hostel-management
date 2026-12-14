import { z } from "zod";

/**
 * The single response envelope every API endpoint returns.
 *
 * Success: `{ success: true, data, meta? }`
 * Failure: `{ success: false, error: { code, message, details? } }`
 *
 * Keeping one shape lets the web client unwrap `data` and surface `error`
 * uniformly, and lets tests assert on structure instead of ad-hoc bodies.
 */

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorBody {
  success: false;
  error: {
    /** Stable machine-readable code, e.g. "VALIDATION_ERROR". */
    code: string;
    message: string;
    /** Optional field-level details, typically Zod issues. */
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

export type Paginated<T> = ApiSuccess<T[]>;

export function success<T>(data: T, meta?: PaginationMeta): ApiSuccess<T> {
  return meta ? { success: true, data, meta } : { success: true, data };
}

export function paginate<T>(
  items: T[],
  meta: Omit<PaginationMeta, "totalPages" | "hasNextPage" | "hasPreviousPage">,
): ApiSuccess<T[]> {
  const totalPages = meta.limit > 0 ? Math.ceil(meta.total / meta.limit) : 0;
  return success(items, {
    ...meta,
    totalPages,
    hasNextPage: meta.page < totalPages,
    hasPreviousPage: meta.page > 1,
  });
}

export function failure(code: string, message: string, details?: unknown): ApiErrorBody {
  const body: ApiErrorBody = { success: false, error: { code, message } };
  if (details !== undefined) {
    body.error.details = details;
  }
  return body;
}

export const paginationMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
});

export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.unknown().optional(),
  }),
});

export function apiSuccessSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    data: dataSchema,
    meta: paginationMetaSchema.optional(),
  });
}
