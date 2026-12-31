import { describe, expect, it } from "vitest";
import { buildHealthPayload } from "./health-payload.js";

describe("buildHealthPayload", () => {
  it("builds ok and degraded health payloads", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    expect(buildHealthPayload(42.9, true, now)).toEqual({
      status: "ok",
      uptimeSeconds: 42,
      timestamp: "2026-01-01T00:00:00.000Z",
    });
    expect(buildHealthPayload(10, false, now).status).toBe("degraded");
  });
});
