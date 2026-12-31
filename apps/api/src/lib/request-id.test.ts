import { describe, expect, it } from "vitest";
import { resolveRequestId } from "./request-id.js";

describe("resolveRequestId", () => {
  it("preserves a provided request ID", () => {
    expect(resolveRequestId("req-123")).toBe("req-123");
  });

  it("generates a UUID when missing or blank", () => {
    const id = resolveRequestId("   ");
    expect(id).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
