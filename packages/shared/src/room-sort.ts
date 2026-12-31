/**
 * Natural sort comparator for room numbers (e.g. "101", "102", "A-12").
 */
export function compareRoomNumbers(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
