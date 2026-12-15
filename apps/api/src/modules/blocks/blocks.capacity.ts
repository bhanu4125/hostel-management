import type {
  BlockRecord,
  BlockView,
  CapacityCounts,
  FloorRecord,
  FloorView,
} from "./blocks.types.js";

/**
 * Pure capacity math shared by the Prisma and in-memory adapters.
 * Occupancy is occupied beds / total beds; a building with no beds yet has
 * rate 0 (never NaN), and occupied can never exceed beds because the
 * allocation service enforces one ACTIVE allocation per bed.
 */
export function occupancyRate(bedCount: number, occupiedBedCount: number): number {
  if (bedCount <= 0) return 0;
  const clamped = Math.min(Math.max(occupiedBedCount, 0), bedCount);
  return Math.round((clamped / bedCount) * 1000) / 1000;
}

export function vacantBedCount(bedCount: number, occupiedBedCount: number): number {
  return Math.max(bedCount - occupiedBedCount, 0);
}

export function toBlockView(block: BlockRecord, counts: CapacityCounts): BlockView {
  return {
    ...block,
    ...counts,
    occupancyRate: occupancyRate(counts.bedCount, counts.occupiedBedCount),
    vacantBedCount: vacantBedCount(counts.bedCount, counts.occupiedBedCount),
  };
}

export function toFloorView(
  floor: FloorRecord,
  counts: Omit<CapacityCounts, "floorCount">,
): FloorView {
  return {
    ...floor,
    roomCount: counts.roomCount,
    bedCount: counts.bedCount,
    occupiedBedCount: counts.occupiedBedCount,
    occupancyRate: occupancyRate(counts.bedCount, counts.occupiedBedCount),
    vacantBedCount: vacantBedCount(counts.bedCount, counts.occupiedBedCount),
  };
}

/** Roll a set of floor counts up into one block-level capacity summary. */
export function summarizeCapacity(
  floors: readonly Omit<CapacityCounts, "floorCount">[],
): CapacityCounts {
  return floors.reduce<CapacityCounts>(
    (acc, floor) => ({
      floorCount: acc.floorCount + 1,
      roomCount: acc.roomCount + floor.roomCount,
      bedCount: acc.bedCount + floor.bedCount,
      occupiedBedCount: acc.occupiedBedCount + floor.occupiedBedCount,
    }),
    { floorCount: 0, roomCount: 0, bedCount: 0, occupiedBedCount: 0 },
  );
}
