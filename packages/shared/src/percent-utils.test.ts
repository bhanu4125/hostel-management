import { describe, expect, it } from "vitest";
import { calculatePercentage } from "./percent-utils.js";

describe("calculatePercentage", () => {
  it("computes rounded percentages", () => {
    expect(calculatePercentage(45, 60)).toBe(75);
    expect(calculatePercentage(1, 3, 2)).toBe(33.33);
  });

  it("returns 0 when total is zero or negative", () => {
    expect(calculatePercentage(10, 0)).toBe(0);
    expect(calculatePercentage(10, -5)).toBe(0);
  });
});
