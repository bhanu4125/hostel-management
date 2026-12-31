/**
 * Compute SQL/list offset and clamped limit from page and pageSize.
 */
export function getOffsetLimit(
  page: number,
  pageSize: number,
  maxPageSize: number = 100,
): { offset: number; limit: number } {
  const safeLimit = Math.min(Math.max(1, Math.floor(pageSize)), maxPageSize);
  const safePage = Math.max(1, Math.floor(page));
  return {
    offset: (safePage - 1) * safeLimit,
    limit: safeLimit,
  };
}
