import { describe, expect, it } from "vitest";
import { calculateLateFee } from "./billing-utils.js";

describe("calculateLateFee", () => {
  it("computes late fee and respects cap", () => {
    expect(calculateLateFee(5, 50)).toBe(250);
    expect(calculateLateFee(10, 50, 300)).toBe(300);
  });

  it("returns 0 when not overdue", () => {
    expect(calculateLateFee(0, 50)).toBe(0);
    expect(calculateLateFee(-2, 50)).toBe(0);
  });
});
