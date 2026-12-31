import { describe, expect, it } from "vitest";
import { splitHighlightSegments } from "./highlight-match";

describe("splitHighlightSegments", () => {
  it("splits matching query segment case-insensitively", () => {
    expect(splitHighlightSegments("Block A Room 101", "room")).toEqual([
      { text: "Block A ", match: false },
      { text: "Room", match: true },
      { text: " 101", match: false },
    ]);
  });
});
