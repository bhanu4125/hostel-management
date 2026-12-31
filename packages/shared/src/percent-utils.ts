/**
 * Calculate percentage (0-100) safely, returning 0 when total is 0 or invalid.
 */
export function calculatePercentage(part: number, total: number, decimals: number = 1): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const raw = (part / total) * 100;
  const factor = 10 ** Math.max(0, Math.floor(decimals));
  return Math.round(raw * factor) / factor;
}
