import { describe, expect, it } from "vitest";
import { getMealLabel } from "./mess-utils.js";

describe("getMealLabel", () => {
  it("returns readable labels for meal types", () => {
    expect(getMealLabel("breakfast")).toBe("Breakfast");
    expect(getMealLabel("snacks")).toBe("Evening Snacks");
  });
});
