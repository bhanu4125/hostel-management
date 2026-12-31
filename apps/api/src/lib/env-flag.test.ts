import { describe, expect, it } from "vitest";
import { parseEnvFlag } from "./env-flag.js";

describe("parseEnvFlag", () => {
  it("parses truthy and falsy env strings", () => {
    expect(parseEnvFlag("true")).toBe(true);
    expect(parseEnvFlag("yes")).toBe(true);
    expect(parseEnvFlag("0")).toBe(false);
    expect(parseEnvFlag(undefined, true)).toBe(true);
  });
});
