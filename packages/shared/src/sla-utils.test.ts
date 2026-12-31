import { describe, expect, it } from "vitest";
import { getSlaHours } from "./sla-utils.js";

describe("getSlaHours", () => {
  it("returns expected SLA hours for each priority", () => {
    expect(getSlaHours("urgent")).toBe(4);
    expect(getSlaHours("high")).toBe(24);
    expect(getSlaHours("medium")).toBe(48);
    expect(getSlaHours("low")).toBe(72);
  });
});
