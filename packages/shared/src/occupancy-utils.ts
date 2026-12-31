/**
 * Compute occupancy status label from occupied and total beds.
 */
export function getOccupancyStatus(
  occupied: number,
  capacity: number,
): "empty" | "available" | "full" | "overbooked" {
  if (capacity <= 0 || occupied <= 0) return "empty";
  if (occupied < capacity) return "available";
  if (occupied === capacity) return "full";
  return "overbooked";
}
