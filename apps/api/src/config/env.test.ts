import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.js";

describe("parseEnv", () => {
  it("applies development defaults", () => {
    const env = parseEnv({});
    expect(env.API_PORT).toBe(4000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.JWT_REFRESH_EXPIRES_IN_DAYS).toBe(30);
  });

  it("rejects malformed values instead of starting misconfigured", () => {
    expect(() => parseEnv({ API_PORT: "not-a-number" })).toThrow(/Invalid API environment/);
    expect(() => parseEnv({ JWT_SECRET: "short" })).toThrow(/Invalid API environment/);
  });

  it("refuses the development JWT secret in production", () => {
    expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(/JWT_SECRET/);
    const env = parseEnv({
      NODE_ENV: "production",
      JWT_SECRET: "a-real-production-secret-value",
    });
    expect(env.NODE_ENV).toBe("production");
  });
});
