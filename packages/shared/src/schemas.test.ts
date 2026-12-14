import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  apiErrorSchema,
  apiSuccessSchema,
  displayNameSchema,
  emailSchema,
  failure,
  idParamSchema,
  isoDateSchema,
  paginate,
  paginationQuerySchema,
  passwordSchema,
  phoneSchema,
  roleSchema,
  success,
} from "./index.js";

describe("base schemas", () => {
  it("normalizes and validates email addresses", () => {
    expect(emailSchema.parse("  Student@Example.COM ")).toBe("student@example.com");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });

  it("enforces the password policy", () => {
    expect(passwordSchema.safeParse("Str0ng!Pass").success).toBe(true);
    expect(passwordSchema.safeParse("alllowercase1!").success).toBe(false);
    expect(passwordSchema.safeParse("NoDigits!Here").success).toBe(false);
    expect(passwordSchema.safeParse("Short1!").success).toBe(false);
    expect(passwordSchema.safeParse("NoSymbol1234").success).toBe(false);
  });

  it("validates names, phones, roles and uuid params", () => {
    expect(displayNameSchema.safeParse("A").success).toBe(false);
    expect(phoneSchema.safeParse("+91 98765-43210").success).toBe(true);
    expect(phoneSchema.safeParse("call-me").success).toBe(false);
    expect(roleSchema.parse("MESS_MANAGER")).toBe("MESS_MANAGER");
    expect(roleSchema.safeParse("student").success).toBe(false);
    const id = "550e8400-e29b-41d4-a716-446655440000";
    expect(idParamSchema.parse({ id })).toEqual({ id });
    expect(idParamSchema.safeParse({ id: "123" }).success).toBe(false);
  });

  it("validates ISO calendar dates", () => {
    expect(isoDateSchema.safeParse("2026-02-28").success).toBe(true);
    expect(isoDateSchema.safeParse("28-02-2026").success).toBe(false);
    expect(isoDateSchema.safeParse("2026-13-01").success).toBe(false);
  });

  it("coerces string pagination query params and caps the page size", () => {
    expect(paginationQuerySchema.parse({})).toMatchObject({
      page: 1,
      limit: 20,
      sortOrder: "asc",
    });
    expect(paginationQuerySchema.parse({ page: "3", limit: "50" })).toMatchObject({
      page: 3,
      limit: 50,
    });
    expect(paginationQuerySchema.safeParse({ limit: "500" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

describe("response envelope", () => {
  it("builds success, paginated and failure bodies", () => {
    expect(success({ id: 1 })).toEqual({ success: true, data: { id: 1 } });
    expect(failure("NOT_FOUND", "Room not found")).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "Room not found" },
    });
    const page = paginate([1, 2], { page: 2, limit: 2, total: 5 });
    expect(page.meta).toEqual({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
    expect(paginate([], { page: 1, limit: 20, total: 0 }).meta?.totalPages).toBe(0);
  });

  it("validates bodies against the envelope schemas", () => {
    const ok = apiSuccessSchema(z.object({ id: z.number() }));
    expect(ok.safeParse(success({ id: 7 })).success).toBe(true);
    expect(ok.safeParse(success({ id: "7" })).success).toBe(false);
    expect(apiErrorSchema.safeParse(failure("VALIDATION_ERROR", "Bad input")).success).toBe(true);
    expect(apiErrorSchema.safeParse({ success: false }).success).toBe(false);
  });
});
