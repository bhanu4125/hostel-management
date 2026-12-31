import { describe, expect, it } from "vitest";
import { maskPhoneNumber } from "./contact-utils.js";

describe("maskPhoneNumber", () => {
  it("masks all but last 4 digits", () => {
    expect(maskPhoneNumber("+91 98765 43210")).toBe("********3210");
  });

  it("masks short numbers completely", () => {
    expect(maskPhoneNumber("1234")).toBe("****");
  });
});
