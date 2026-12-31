/**
 * Calculate late fee given days overdue, daily rate, and optional cap.
 */
export function calculateLateFee(
  daysOverdue: number,
  dailyRate: number,
  maxFee: number = Number.POSITIVE_INFINITY,
): number {
  if (daysOverdue <= 0 || dailyRate <= 0) return 0;
  const raw = Math.floor(daysOverdue) * dailyRate;
  return Math.min(raw, maxFee);
}
