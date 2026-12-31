import { describe, expect, it } from "vitest";
import { extractBearerToken } from "./bearer-token.js";

describe("extractBearerToken", () => {
  it("extracts token from Bearer header", () => {
    expect(extractBearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(extractBearerToken("bearer token123")).toBe("token123");
    expect(extractBearerToken("Basic xyz")).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
  });
});
