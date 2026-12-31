import { describe, expect, it } from "vitest";
import { getOffsetLimit } from "./offset-utils.js";

describe("getOffsetLimit", () => {
  it("computes offset and clamps limit", () => {
    expect(getOffsetLimit(3, 20)).toEqual({ offset: 40, limit: 20 });
    expect(getOffsetLimit(1, 500, 100)).toEqual({ offset: 0, limit: 100 });
  });
});
