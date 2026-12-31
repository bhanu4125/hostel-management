import { describe, expect, it } from "vitest";
import { parseQueryBoolean } from "./query-parse.js";

describe("parseQueryBoolean", () => {
  it("parses truthy and falsy query strings", () => {
    expect(parseQueryBoolean("true")).toBe(true);
    expect(parseQueryBoolean("1")).toBe(true);
    expect(parseQueryBoolean("false")).toBe(false);
    expect(parseQueryBoolean("0")).toBe(false);
    expect(parseQueryBoolean("unknown", true)).toBe(true);
  });
});
