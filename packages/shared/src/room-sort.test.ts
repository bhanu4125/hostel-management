import { describe, expect, it } from "vitest";
import { compareRoomNumbers } from "./room-sort.js";

describe("compareRoomNumbers", () => {
  it("sorts room numbers naturally", () => {
    const rooms = ["A-10", "A-2", "A-1"];
    expect([...rooms].sort(compareRoomNumbers)).toEqual(["A-1", "A-2", "A-10"]);
  });
});
