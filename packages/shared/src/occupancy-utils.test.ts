import { describe, expect, it } from "vitest";
import { getOccupancyStatus } from "./occupancy-utils.js";

describe("getOccupancyStatus", () => {
  it("classifies empty, available, full, and overbooked", () => {
    expect(getOccupancyStatus(0, 4)).toBe("empty");
    expect(getOccupancyStatus(2, 4)).toBe("available");
    expect(getOccupancyStatus(4, 4)).toBe("full");
    expect(getOccupancyStatus(5, 4)).toBe("overbooked");
  });
});
