import { describe, expect, it } from "vitest";
import { normalizeWhitespace, slugify } from "./string-utils.js";

describe("normalizeWhitespace", () => {
  it("trims and collapses internal whitespace", () => {
    expect(normalizeWhitespace("  Block   A   Room  101  ")).toBe("Block A Room 101");
  });
});

describe("slugify", () => {
  it("creates a clean lowercase slug", () => {
    expect(slugify("Hostel Block A - Floor 2!")).toBe("hostel-block-a-floor-2");
  });
});
