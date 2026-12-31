import { describe, expect, it } from "vitest";
import { formatRetryAfterSeconds } from "./rate-limit-header.js";

describe("formatRetryAfterSeconds", () => {
  it("rounds up milliseconds to whole seconds", () => {
    expect(formatRetryAfterSeconds(1500)).toBe("2");
    expect(formatRetryAfterSeconds(0)).toBe("1");
    expect(formatRetryAfterSeconds(-100)).toBe("1");
  });
});
