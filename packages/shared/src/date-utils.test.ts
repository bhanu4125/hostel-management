import { describe, expect, it } from "vitest";
import { daysBetween, isValidDateRange } from "./date-utils.js";

describe("isValidDateRange", () => {
  it("returns true when start is before or equal to end", () => {
    expect(isValidDateRange("2026-01-01", "2026-01-10")).toBe(true);
    expect(isValidDateRange("2026-01-01", "2026-01-01")).toBe(true);
  });

  it("returns false when start is after end or invalid", () => {
    expect(isValidDateRange("2026-01-10", "2026-01-01")).toBe(false);
    expect(isValidDateRange("invalid", "2026-01-01")).toBe(false);
  });
});

describe("daysBetween", () => {
  it("computes whole days between dates", () => {
    expect(daysBetween("2026-01-01", "2026-01-06")).toBe(5);
  });

  it("returns 0 for reversed or invalid dates", () => {
    expect(daysBetween("2026-01-06", "2026-01-01")).toBe(0);
    expect(daysBetween("bad", "2026-01-01")).toBe(0);
  });
});
