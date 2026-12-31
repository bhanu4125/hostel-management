import { describe, expect, it } from "vitest";
import { getEmailDomain, normalizeEmail } from "./email-utils.js";

describe("email-utils", () => {
  it("normalizes email and extracts domain", () => {
    expect(normalizeEmail("  Student@Hostel.EDU  ")).toBe("student@hostel.edu");
    expect(getEmailDomain("Student@Hostel.EDU")).toBe("hostel.edu");
    expect(getEmailDomain("invalid-email")).toBe("");
  });
});
