import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Role } from "@hms/shared";
import type { AccessTokenPayload } from "./auth.types.js";

/**
 * Cryptographic primitives for auth, built on node:crypto so the module has
 * no extra dependencies: scrypt password hashing, HS256 access tokens
 * (compact JWT), opaque refresh tokens stored as SHA-256 hashes.
 */

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return [
    "scrypt",
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const [, nRaw, rRaw, pRaw, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64 ?? "", "base64");
  if (expected.length === 0) {
    return false;
  }
  let actual: Buffer;
  try {
    actual = scryptSync(password, Buffer.from(saltB64 ?? "", "base64"), expected.length, {
      N: Number(nRaw),
      r: Number(rRaw),
      p: Number(pRaw),
    });
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Parses durations like "15m", "2h", "30d", "90s" into seconds. */
export function parseDurationToSeconds(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value.trim());
  if (!match) {
    throw new Error(`Unsupported duration "${value}"; expected e.g. "15m"`);
  }
  const amount = Number(match[1]);
  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount * (multipliers[match[2] ?? "s"] ?? 1);
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function hmacSha256Base64Url(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export interface SignAccessTokenInput {
  userId: string;
  email: string;
  role: Role;
}

export function signAccessToken(
  input: SignAccessTokenInput,
  secret: string,
  expiresInSeconds: number,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const header = base64UrlJson({ alg: "HS256", typ: "JWT" });
  const payload: AccessTokenPayload = {
    sub: input.userId,
    email: input.email,
    role: input.role,
    iat: nowSeconds,
    exp: nowSeconds + expiresInSeconds,
  };
  const body = `${header}.${base64UrlJson(payload)}`;
  return `${body}.${hmacSha256Base64Url(body, secret)}`;
}

export function verifyAccessToken(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): AccessTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed access token");
  }
  const [header, body, signature] = parts as [string, string, string];
  const expected = hmacSha256Base64Url(`${header}.${body}`, secret);
  const givenBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (givenBuf.length !== expectedBuf.length || !timingSafeEqual(givenBuf, expectedBuf)) {
    throw new Error("Invalid access token signature");
  }
  let payload: AccessTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AccessTokenPayload;
  } catch {
    throw new Error("Malformed access token payload");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    throw new Error("Access token expired");
  }
  if (!payload.sub || !payload.email || !payload.role) {
    throw new Error("Access token payload is incomplete");
  }
  return payload;
}

/** Opaque refresh token: 32 random bytes, base64url-encoded for transport. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only this hash is persisted, so a database leak yields no usable tokens. */
export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
