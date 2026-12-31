import { describe, expect, it } from "vitest";
import { normalizeSortDirection } from "./sort-utils.js";

describe("normalizeSortDirection", () => {
  it("normalizes valid directions and falls back otherwise", () => {
    expect(normalizeSortDirection("DESC")).toBe("desc");
    expect(normalizeSortDirection("asc")).toBe("asc");
    expect(normalizeSortDirection("invalid", "desc")).toBe("desc");
  });
});
