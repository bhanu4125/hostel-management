import { randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../common/errors.js";
import { parseCookies } from "../modules/auth/auth.cookies.js";

export const CSRF_COOKIE = "hms_csrf";
export const CSRF_HEADER = "x-csrf-token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
// Credential endpoints run before any CSRF cookie exists; refresh is
// protected by the httpOnly cookie + SameSite=Lax and the origin check.
const EXEMPT_SUFFIXES = ["/auth/login", "/auth/register", "/auth/csrf", "/auth/refresh"];

export function generateCsrfToken(): string {
  return randomBytes(32).toString("hex");
}

function tokensMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit CSRF protection for browser-driven mutations. Applies when
 * the request looks like a browser call (an Origin header, or the refresh
 * cookie is present); header-less API clients (curl, tests, services) are
 * unaffected. The Origin must also be on the CORS allow-list.
 */
export function csrfProtection(allowedOrigins: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    if (EXEMPT_SUFFIXES.some((suffix) => req.path.endsWith(suffix))) {
      next();
      return;
    }
    const origin = req.header("origin");
    const cookies = parseCookies(req.header("cookie"));
    const hasRefreshCookie = cookies["hms_refresh"] !== undefined;
    if (!origin && !hasRefreshCookie) {
      next();
      return;
    }
    if (origin && !allowedOrigins.includes(origin)) {
      next(new AppError(403, "CSRF_FAILED", "Origin is not allowed"));
      return;
    }
    const headerToken = req.header(CSRF_HEADER);
    const cookieToken = cookies[CSRF_COOKIE];
    if (!headerToken || !cookieToken || !tokensMatch(headerToken, cookieToken)) {
      next(new AppError(403, "CSRF_FAILED", "Missing or invalid CSRF token"));
      return;
    }
    next();
  };
}
