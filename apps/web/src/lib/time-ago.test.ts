import { describe, expect, it } from "vitest";
import { formatTimeAgo } from "./time-ago";

describe("formatTimeAgo", () => {
  it("formats seconds, minutes, hours, and days", () => {
    const now = new Date("2026-01-10T12:00:00Z");
    expect(formatTimeAgo(new Date("2026-01-10T11:59:30Z"), now)).toBe("just now");
    expect(formatTimeAgo(new Date("2026-01-10T11:45:00Z"), now)).toBe("15m ago");
    expect(formatTimeAgo(new Date("2026-01-10T09:00:00Z"), now)).toBe("3h ago");
    expect(formatTimeAgo(new Date("2026-01-08T12:00:00Z"), now)).toBe("2d ago");
  });
});
