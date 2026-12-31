/**
 * Neutralize potential CSV formula injection prefixes (=, +, -, @).
 */
export function sanitizeCsvFormula(value: string): string {
  if (/^[=+\-@]/.test(value)) {
    return `'${value}`;
  }
  return value;
}
