import { describe, expect, it } from "vitest";
import { pluralize } from "./pluralize";

describe("pluralize", () => {
  it("returns singular for 1 and plural otherwise", () => {
    expect(pluralize(1, "bed")).toBe("bed");
    expect(pluralize(0, "bed")).toBe("beds");
    expect(pluralize(3, "bed")).toBe("beds");
  });
});
