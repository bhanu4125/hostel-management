import { describe, expect, it } from "vitest";
import { getInitials } from "./avatar-utils";

describe("getInitials", () => {
  it("extracts first and last initials", () => {
    expect(getInitials("Aarav Sharma")).toBe("AS");
    expect(getInitials("Priya")).toBe("PR");
    expect(getInitials("   ")).toBe("?");
  });
});
