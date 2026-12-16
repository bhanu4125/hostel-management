import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  apiErrorSchema,
  apiSuccessSchema,
  failure,
  paginate,
  paginationMetaSchema,
  success,
} from "./index.js";

describe("API envelope helpers", () => {
  it("wraps successes with optional meta", () => {
    expect(success({ id: 1 })).toEqual({ success: true, data: { id: 1 } });
    expect(failure("NOT_FOUND", "Thing not found")).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "Thing not found" },
    });
  });

  it("paginates with computed total pages and navigation flags", () => {
    const page = paginate([1, 2], { page: 2, limit: 2, total: 5 });
    expect(page.meta).toEqual({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
    const last = paginate([5], { page: 3, limit: 2, total: 5 });
    expect(last.meta?.hasNextPage).toBe(false);
    const empty = paginate([], { page: 1, limit: 20, total: 0 });
    expect(empty.meta?.totalPages).toBe(0);
  });

  it("validates success/error envelopes against their schemas", () => {
    const userSchema = apiSuccessSchema(z.object({ id: z.string() }));
    expect(userSchema.parse({ success: true, data: { id: "u1" } }).data.id).toBe("u1");
    expect(() => userSchema.parse({ success: true, data: { id: 42 } })).toThrow();
    expect(() =>
      userSchema.parse({ success: false, error: { code: "X", message: "Y" } }),
    ).toThrow();

    expect(
      apiErrorSchema.parse({ success: false, error: { code: "NOT_FOUND", message: "Nope" } }).error
        .code,
    ).toBe("NOT_FOUND");
    expect(() => apiErrorSchema.parse({ success: false, error: { code: "X" } })).toThrow();
    expect(
      paginationMetaSchema.parse({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      }).total,
    ).toBe(0);
  });
});
