import { describe, expect, it } from "vitest";
import { buildCsv, escapeCsvCell } from "./csv-export";

describe("csv-export", () => {
  it("escapes quotes and commas", () => {
    expect(escapeCsvCell('Room "A", 101')).toBe('"Room ""A"", 101"');
  });

  it("builds a complete CSV string", () => {
    expect(buildCsv(["Room", "Beds"], [["101", 4]])).toBe("Room,Beds\n101,4");
  });
});
