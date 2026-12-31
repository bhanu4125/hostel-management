import { describe, expect, it } from "vitest";
import { sanitizeCsvFormula } from "./csv-safe.js";

describe("sanitizeCsvFormula", () => {
  it("prefixes formula-like values with a single quote", () => {
    expect(sanitizeCsvFormula("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvFormula("+1234")).toBe("'+1234");
    expect(sanitizeCsvFormula("Normal Text")).toBe("Normal Text");
  });
});
