import { validationError } from "../../common/errors.js";
import type { BedCounts, BedRecord, RoomCategory, RoomRecord, RoomView } from "./rooms.types.js";

/** Canonical bed capacity per room category — the single source of truth. */
export const CAPACITY_BY_CATEGORY: Record<RoomCategory, number> = {
  SINGLE: 1,
  DOUBLE: 2,
  TRIPLE: 3,
};

export function capacityForCategory(category: RoomCategory): number {
  return CAPACITY_BY_CATEGORY[category];
}

/**
 * Resolves the effective capacity for a create/update payload. When a
 * capacity is supplied it must agree with the category; a mismatch is a
 * client error, not silently coerced data.
 */
export function resolveCapacity(category: RoomCategory, capacity?: number): number {
  const expected = capacityForCategory(category);
  if (capacity !== undefined && capacity !== expected) {
    throw validationError(
      `Capacity ${capacity} does not match category ${category} (expected ${expected})`,
    );
  }
  return expected;
}

export function emptyBedCounts(): BedCounts {
  return { total: 0, vacant: 0, occupied: 0, reserved: 0, maintenance: 0 };
}

export function countBeds(beds: readonly BedRecord[]): BedCounts {
  const counts = emptyBedCounts();
  for (const bed of beds) {
    counts.total += 1;
    if (bed.status === "VACANT") counts.vacant += 1;
    else if (bed.status === "OCCUPIED") counts.occupied += 1;
    else if (bed.status === "RESERVED") counts.reserved += 1;
    else counts.maintenance += 1;
  }
  return counts;
}

export function toRoomView(room: RoomRecord, bedCounts: BedCounts): RoomView {
  return { ...room, bedCounts };
}

/** Beds that can still take a new allocation right now. */
export function isBedAllocatable(bed: BedRecord): boolean {
  return bed.isActive && bed.status === "VACANT";
}
