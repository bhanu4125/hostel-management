export type SortDirection = "asc" | "desc";

/**
 * Normalize sort direction to 'asc' or 'desc'.
 */
export function normalizeSortDirection(
  input: unknown,
  fallback: SortDirection = "asc",
): SortDirection {
  if (typeof input !== "string") return fallback;
  const lower = input.trim().toLowerCase();
  if (lower === "asc" || lower === "desc") return lower;
  return fallback;
}
