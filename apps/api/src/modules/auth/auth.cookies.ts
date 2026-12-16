/** Refresh-token cookie helpers (manual parsing — no cookie-parser dep). */
export const REFRESH_COOKIE = "hms_refresh";
export const REFRESH_COOKIE_PATH = "/api/v1/auth";

export interface RefreshCookieOptions {
  maxAgeMs?: number;
  secure?: boolean;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (!rawName || rest.length === 0) continue;
    cookies[rawName] = decodeURIComponent(rest.join("="));
  }
  return cookies;
}

export function refreshTokenFromRequest(req: {
  header(name: string): string | undefined;
}): string | null {
  const cookies = parseCookies(req.header("cookie"));
  return cookies[REFRESH_COOKIE] ?? null;
}

export function buildRefreshCookieAttributes(options: RefreshCookieOptions = {}): string {
  const maxAgeSeconds = Math.floor((options.maxAgeMs ?? 30 * 86_400_000) / 1000);
  const secure = options.secure ?? process.env["NODE_ENV"] === "production";
  return [
    `Path=${REFRESH_COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
