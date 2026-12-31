/**
 * Format Retry-After header value in whole seconds (minimum 1).
 */
export function formatRetryAfterSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "1";
  return String(Math.max(1, Math.ceil(ms / 1000)));
}
