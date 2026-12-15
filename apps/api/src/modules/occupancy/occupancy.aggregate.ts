import type { BedRecord, BedStatus, RoomCategory } from "../rooms/rooms.types.js";
import type {
  BedCell,
  BlockHeat,
  FloorHeat,
  OccupancyCounts,
  OccupancyHeatmap,
  OccupancySnapshot,
  OccupancySummary,
  RoomCell,
} from "./occupancy.types.js";

export function emptyCounts(): OccupancyCounts {
  return { totalBeds: 0, occupied: 0, vacant: 0, reserved: 0, maintenance: 0, occupancyRate: 0 };
}

export function withRate(counts: OccupancyCounts): OccupancyCounts {
  return {
    ...counts,
    occupancyRate:
      counts.totalBeds > 0 ? Math.round((counts.occupied / counts.totalBeds) * 1000) / 1000 : 0,
  };
}

export function addCounts(a: OccupancyCounts, b: OccupancyCounts): OccupancyCounts {
  return withRate({
    totalBeds: a.totalBeds + b.totalBeds,
    occupied: a.occupied + b.occupied,
    vacant: a.vacant + b.vacant,
    reserved: a.reserved + b.reserved,
    maintenance: a.maintenance + b.maintenance,
    occupancyRate: 0,
  });
}

export function sumCounts(list: readonly OccupancyCounts[]): OccupancyCounts {
  return list.reduce<OccupancyCounts>((acc, c) => addCounts(acc, c), emptyCounts());
}

/**
 * Effective bed state for display: a bed under maintenance stays MAINTENANCE
 * (it cannot hold an ACTIVE allocation); otherwise an ACTIVE allocation
 * makes it OCCUPIED regardless of a stale stored status; RESERVED is kept.
 */
export function effectiveBedStatus(
  bed: BedRecord,
  activeStudentByBed: ReadonlyMap<string, string>,
): { status: BedStatus; studentId: string | null } {
  if (bed.status === "MAINTENANCE") return { status: "MAINTENANCE", studentId: null };
  const studentId = activeStudentByBed.get(bed.id) ?? null;
  if (studentId) return { status: "OCCUPIED", studentId };
  if (bed.status === "RESERVED") return { status: "RESERVED", studentId: null };
  return { status: "VACANT", studentId: null };
}

function countsFromCells(cells: readonly BedCell[]): OccupancyCounts {
  const counts = emptyCounts();
  for (const cell of cells) {
    counts.totalBeds += 1;
    if (cell.status === "OCCUPIED") counts.occupied += 1;
    else if (cell.status === "VACANT") counts.vacant += 1;
    else if (cell.status === "RESERVED") counts.reserved += 1;
    else counts.maintenance += 1;
  }
  return withRate(counts);
}

/** Builds the block → floor → room → bed heatmap from a flat snapshot. */
export function buildHeatmap(
  snapshot: OccupancySnapshot,
  generatedAt: Date = new Date(),
): OccupancyHeatmap {
  const activeStudentByBed = new Map(snapshot.activeAllocations.map((a) => [a.bedId, a.studentId]));
  const bedsByRoom = new Map<string, BedRecord[]>();
  for (const bed of snapshot.beds.filter((b) => b.isActive)) {
    const list = bedsByRoom.get(bed.roomId) ?? [];
    list.push(bed);
    bedsByRoom.set(bed.roomId, list);
  }
  const roomsByFloor = new Map<string, RoomCell[]>();
  const byCategoryRooms: RoomCell[] = [];
  for (const room of snapshot.rooms.filter((r) => r.isActive)) {
    const beds = (bedsByRoom.get(room.id) ?? [])
      .map((bed) => {
        const effective = effectiveBedStatus(bed, activeStudentByBed);
        const cell: BedCell = {
          bedId: bed.id,
          bedNumber: bed.bedNumber,
          label: bed.label,
          assetTag: bed.assetTag,
          status: effective.status,
          studentId: effective.studentId,
        };
        return cell;
      })
      .sort((a, b) => a.bedNumber.localeCompare(b.bedNumber));
    const cell: RoomCell = {
      roomId: room.id,
      roomNumber: room.roomNumber,
      category: room.category,
      acType: room.acType,
      capacity: room.capacity,
      counts: countsFromCells(beds),
      beds,
    };
    byCategoryRooms.push(cell);
    const list = roomsByFloor.get(room.floorId) ?? [];
    list.push(cell);
    roomsByFloor.set(room.floorId, list);
  }

  const floorsByBlock = new Map<string, FloorHeat[]>();
  for (const floor of snapshot.floors.filter((f) => f.isActive)) {
    const rooms = (roomsByFloor.get(floor.id) ?? []).sort((a, b) =>
      a.roomNumber.localeCompare(b.roomNumber),
    );
    const heat: FloorHeat = {
      floorId: floor.id,
      floorNumber: floor.floorNumber,
      name: floor.name,
      counts: sumCounts(rooms.map((r) => r.counts)),
      rooms,
    };
    const list = floorsByBlock.get(floor.blockId) ?? [];
    list.push(heat);
    floorsByBlock.set(floor.blockId, list);
  }

  const blocks: BlockHeat[] = snapshot.blocks
    .filter((b) => b.isActive)
    .map((block) => {
      const floors = (floorsByBlock.get(block.id) ?? []).sort(
        (a, b) => a.floorNumber - b.floorNumber,
      );
      return {
        blockId: block.id,
        blockName: block.name,
        counts: sumCounts(floors.map((f) => f.counts)),
        floors,
      };
    })
    .sort((a, b) => a.blockName.localeCompare(b.blockName));

  const byCategory = {
    SINGLE: countsFromCells(
      byCategoryRooms.filter((r) => r.category === "SINGLE").flatMap((r) => r.beds),
    ),
    DOUBLE: countsFromCells(
      byCategoryRooms.filter((r) => r.category === "DOUBLE").flatMap((r) => r.beds),
    ),
    TRIPLE: countsFromCells(
      byCategoryRooms.filter((r) => r.category === "TRIPLE").flatMap((r) => r.beds),
    ),
  } satisfies Record<RoomCategory, OccupancyCounts>;

  return {
    generatedAt: generatedAt.toISOString(),
    totals: sumCounts(blocks.map((b) => b.counts)),
    byCategory,
    blocks,
  };
}

/** Summary view: same rollups with the bed cells stripped out. */
export function toSummary(heatmap: OccupancyHeatmap): OccupancySummary {
  return {
    generatedAt: heatmap.generatedAt,
    totals: heatmap.totals,
    byCategory: heatmap.byCategory,
    blocks: heatmap.blocks.map((block) => ({
      blockId: block.blockId,
      blockName: block.blockName,
      counts: block.counts,
      floors: block.floors.map((floor) => ({
        floorId: floor.floorId,
        floorNumber: floor.floorNumber,
        name: floor.name,
        counts: floor.counts,
      })),
    })),
  };
}
