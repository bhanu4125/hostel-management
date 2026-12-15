/**
 * Date helpers for allocation boundaries. All allocation dates are calendar
 * dates (Prisma `@db.Date`); inputs arrive as `YYYY-MM-DD` and default to
 * today UTC so services stay deterministic in tests via explicit inputs.
 */
export function parseIsoDate(value: string | undefined, fallback: Date = new Date()): Date {
  if (!value) {
    const d = new Date(
      Date.UTC(fallback.getUTCFullYear(), fallback.getUTCMonth(), fallback.getUTCDate()),
    );
    return d;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return parsed;
}

export function isDateAfter(end: Date, start: Date): boolean {
  return end.getTime() >= start.getTime();
}
