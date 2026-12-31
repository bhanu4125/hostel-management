import { describe, expect, it } from "vitest";
import { getStatusTone } from "./status-badge";

describe("getStatusTone", () => {
  it("maps known statuses to semantic tones", () => {
    expect(getStatusTone("PAID")).toBe("success");
    expect(getStatusTone("pending")).toBe("warning");
    expect(getStatusTone("overdue")).toBe("danger");
  });

  it("falls back to neutral for unknown statuses", () => {
    expect(getStatusTone("archived")).toBe("neutral");
  });
});
