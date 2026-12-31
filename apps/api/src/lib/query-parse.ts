/**
 * Parse a query string boolean parameter.
 */
export function parseQueryBoolean(value: unknown, defaultValue: boolean = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  return defaultValue;
}
