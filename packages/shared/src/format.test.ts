import { describe, expect, it } from "vitest";
import { formatCompactNumber, formatCurrency } from "./format.js";

describe("formatCurrency", () => {
  it("formats positive INR amounts", () => {
    const result = formatCurrency(1500, "INR", "en-IN");
    expect(result).toContain("1,500.00");
  });

  it("handles non-finite numbers safely", () => {
    const result = formatCurrency(Number.NaN, "USD", "en-US");
    expect(result).toBe("$0.00");
  });
});

describe("formatCompactNumber", () => {
  it("formats thousands compactly", () => {
    expect(formatCompactNumber(1500)).toBe("1.5K");
  });

  it("returns 0 for non-finite values", () => {
    expect(formatCompactNumber(Number.POSITIVE_INFINITY)).toBe("0");
  });
});
