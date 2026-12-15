import { createHmac, timingSafeEqual } from "node:crypto";
import type { GatePassRecord } from "./gatepasses.types.js";

/**
 * Signed gate-pass QR tokens: `base64url(payload).base64url(hmac-sha256)`.
 * The payload binds the pass id, student and window end; the HMAC (server
 * secret only) makes tokens impossible to forge or edit. Verification
 * reports expiry separately from validity: a student returning LATE must
 * still be able to check in (the curfew detector flags them afterwards),
 * so `expired` is information, not a rejection.
 */
export interface QrTokenPayload {
  passId: string;
  studentId: string;
  /** Epoch seconds = expectedReturnAt. */
  exp: number;
  /** Epoch seconds when the token was issued. */
  iat: number;
}

export type QrVerification =
  { valid: true; payload: QrTokenPayload; expired: boolean } | { valid: false; error: string };

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function sign(payloadPart: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadPart).digest("base64url");
}

export function createGatePassToken(
  pass: Pick<GatePassRecord, "id" | "studentId" | "expectedReturnAt">,
  secret: string,
  now: Date = new Date(),
): string {
  const payload: QrTokenPayload = {
    passId: pass.id,
    studentId: pass.studentId,
    exp: Math.floor(pass.expectedReturnAt.getTime() / 1000),
    iat: Math.floor(now.getTime() / 1000),
  };
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  return `${payloadPart}.${sign(payloadPart, secret)}`;
}

export function verifyGatePassToken(
  token: string,
  secret: string,
  now: Date = new Date(),
): QrVerification {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, error: "Malformed QR token" };
  }
  const [payloadPart, signature] = parts as [string, string];
  const expected = sign(payloadPart, secret);
  const givenBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (givenBuf.length !== expectedBuf.length || !timingSafeEqual(givenBuf, expectedBuf)) {
    return { valid: false, error: "QR token signature mismatch" };
  }
  let payload: QrTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as QrTokenPayload;
  } catch {
    return { valid: false, error: "QR token payload is unreadable" };
  }
  if (
    typeof payload.passId !== "string" ||
    typeof payload.studentId !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return { valid: false, error: "QR token payload is incomplete" };
  }
  const expired = Math.floor(now.getTime() / 1000) > payload.exp;
  return { valid: true, payload, expired };
}
