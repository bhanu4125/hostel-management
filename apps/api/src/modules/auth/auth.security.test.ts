import { describe, expect, it } from "vitest";
import {
  generateRefreshToken,
  hashPassword,
  hashRefreshToken,
  parseDurationToSeconds,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from "./auth.security.js";

const SECRET = "security-test-secret-value-123456";

describe("password hashing", () => {
  it("round-trips the correct password and rejects wrong ones", () => {
    const stored = hashPassword("Str0ng!Pass99");
    expect(verifyPassword("Str0ng!Pass99", stored)).toBe(true);
    expect(verifyPassword("Wr0ng!Pass99", stored)).toBe(false);
  });

  it("salts every hash and rejects malformed stored values", () => {
    expect(hashPassword("same-password")).not.toBe(hashPassword("same-password"));
    expect(verifyPassword("x", "not-a-hash")).toBe(false);
    expect(verifyPassword("x", "scrypt$bad")).toBe(false);
  });
});

describe("access tokens", () => {
  it("signs and verifies a payload", () => {
    const token = signAccessToken(
      { userId: "user-1", email: "a@example.com", role: "WARDEN" },
      SECRET,
      900,
      1_000_000,
    );
    const payload = verifyAccessToken(token, SECRET, 1_000_100);
    expect(payload).toMatchObject({
      sub: "user-1",
      email: "a@example.com",
      role: "WARDEN",
      exp: 1_000_900,
    });
  });

  it("rejects tampered, wrong-secret and expired tokens", () => {
    const token = signAccessToken(
      { userId: "user-1", email: "a@example.com", role: "STUDENT" },
      SECRET,
      60,
      1_000_000,
    );
    const tampered = `${token.slice(0, -2)}aa`;
    expect(() => verifyAccessToken(tampered, SECRET, 1_000_010)).toThrow();
    expect(() => verifyAccessToken(token, "a-different-secret-value-123456", 1_000_010)).toThrow();
    expect(() => verifyAccessToken(token, SECRET, 1_000_061)).toThrow(/expired/);
    expect(() => verifyAccessToken("only.two", SECRET, 1_000_010)).toThrow();
  });
});

describe("durations and refresh tokens", () => {
  it("parses s/m/h/d durations and rejects garbage", () => {
    expect(parseDurationToSeconds("90s")).toBe(90);
    expect(parseDurationToSeconds("15m")).toBe(900);
    expect(parseDurationToSeconds("2h")).toBe(7200);
    expect(parseDurationToSeconds("30d")).toBe(2592000);
    expect(() => parseDurationToSeconds("15")).toThrow();
    expect(() => parseDurationToSeconds("soon")).toThrow();
  });

  it("generates unique opaque tokens and hashes them deterministically", () => {
    const a = generateRefreshToken();
    const b = generateRefreshToken();
    expect(a).not.toBe(b);
    expect(hashRefreshToken(a)).toBe(hashRefreshToken(a));
    expect(hashRefreshToken(a)).not.toBe(a);
    expect(hashRefreshToken(a)).toHaveLength(64);
  });
});
