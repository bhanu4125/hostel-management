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

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/=+$/, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error(`Invalid base32 character: ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function totpForStep(secretBase32: string, step: number): string {
  const key = base32Decode(secretBase32);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function totpCode(secretBase32: string, nowMs: number = Date.now()): string {
  return totpForStep(secretBase32, Math.floor(nowMs / 30_000));
}

/** Accepts the current step and one step either side for clock skew. */
export function verifyTotp(
  secretBase32: string,
  code: string,
  nowMs: number = Date.now(),
): boolean {
  const cleaned = code.trim().replace(/\s/g, "");
  if (!/^\d{6}$/.test(cleaned)) return false;
  const step = Math.floor(nowMs / 30_000);
  for (const candidate of [step - 1, step, step + 1]) {
    const expected = totpForStep(secretBase32, candidate);
    const a = Buffer.from(expected);
    const b = Buffer.from(cleaned);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

export function buildOtpAuthUrl(email: string, secretBase32: string): string {
  const label = encodeURIComponent(`HMS:${email}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=HMS&digits=6&period=30`;
}

export interface MfaChallengePayload {
  sub: string;
  purpose: "mfa";
  iat: number;
  exp: number;
}

export function signMfaChallenge(
  userId: string,
  secret: string,
  expiresInSeconds = 300,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const header = base64UrlJson({ alg: "HS256", typ: "JWT" });
  const payload: MfaChallengePayload = {
    sub: userId,
    purpose: "mfa",
    iat: nowSeconds,
    exp: nowSeconds + expiresInSeconds,
  };
  const body = `${header}.${base64UrlJson(payload)}`;
  return `${body}.${hmacSha256Base64Url(body, secret)}`;
}

export function verifyMfaChallenge(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): MfaChallengePayload {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed MFA challenge token");
  const [header, body, signature] = parts as [string, string, string];
  const expected = hmacSha256Base64Url(`${header}.${body}`, secret);
  const givenBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (givenBuf.length !== expectedBuf.length || !timingSafeEqual(givenBuf, expectedBuf)) {
    throw new Error("Invalid MFA challenge signature");
  }
  let payload: MfaChallengePayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as MfaChallengePayload;
  } catch {
    throw new Error("Malformed MFA challenge payload");
  }
  if (payload.purpose !== "mfa" || !payload.sub) {
    throw new Error("Not an MFA challenge token");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    throw new Error("MFA challenge token expired");
  }
  return payload;
}

/** Only this hash is persisted, so a database leak yields no usable tokens. */
export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
