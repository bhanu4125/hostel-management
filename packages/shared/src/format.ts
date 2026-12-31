/**
 * Format a numeric amount as a localized currency string.
 */
export function formatCurrency(
  amount: number,
  currency: string = "INR",
  locale: string = "en-IN",
): string {
  if (!Number.isFinite(amount)) {
    return formatCurrency(0, currency, locale);
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Format a compact numeric count (e.g. 1200 -> 1.2K).
 */
export function formatCompactNumber(value: number, locale: string = "en-US"): string {
  if (!Number.isFinite(value)) {
    return "0";
  }
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}
