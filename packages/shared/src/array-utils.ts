/**
 * Split an array into fixed-size chunks.
 */
export function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const safeSize = Math.max(1, Math.floor(size));
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    result.push(items.slice(i, i + safeSize));
  }
  return result;
}

/**
 * Return unique items preserving first-seen order.
 */
export function uniqueItems<T>(items: readonly T[]): T[] {
  return Array.from(new Set(items));
}
