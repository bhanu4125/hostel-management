import { describe, expect, it } from "vitest";
import { calculatePagination } from "./pagination.js";

describe("calculatePagination", () => {
  it("calculates totalPages and navigation flags", () => {
    expect(calculatePagination(2, 10, 35)).toEqual({
      page: 2,
      pageSize: 10,
      totalItems: 35,
      totalPages: 4,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });

  it("clamps out-of-range page numbers", () => {
    const meta = calculatePagination(99, 10, 15);
    expect(meta.page).toBe(2);
    expect(meta.hasNextPage).toBe(false);
    expect(meta.hasPrevPage).toBe(true);
  });
});
