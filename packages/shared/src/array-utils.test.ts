import { describe, expect, it } from "vitest";
import { chunkArray, uniqueItems } from "./array-utils.js";

describe("chunkArray", () => {
  it("splits array into chunks of given size", () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe("uniqueItems", () => {
  it("deduplicates while preserving order", () => {
    expect(uniqueItems(["a", "b", "a", "c", "b"])).toEqual(["a", "b", "c"]);
  });
});
