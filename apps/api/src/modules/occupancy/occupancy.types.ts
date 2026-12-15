import type {
  AcType,
  BedRecord,
  BedStatus,
  RoomCategory,
  RoomRecord,
} from "../rooms/rooms.types.js";

export interface OccupancyCounts {
  totalBeds: number;
  occupied: number;
  vacant: number;
  reserved: number;
  maintenance: number;
  occupancyRate: number;
}

export interface BedCell {
  bedId: string;
  bedNumber: string;
  label: string | null;
  assetTag: string | null;
  /** Effective state: ACTIVE allocation wins over stored status except maintenance. */
  status: BedStatus;
  studentId: string | null;
}

export interface RoomCell {
  roomId: string;
  roomNumber: string;
  category: RoomCategory;
  acType: AcType;
  capacity: number;
  counts: OccupancyCounts;
  beds: BedCell[];
}

export interface FloorHeat {
  floorId: string;
  floorNumber: number;
  name: string | null;
  counts: OccupancyCounts;
  rooms: RoomCell[];
}

export interface BlockHeat {
  blockId: string;
  blockName: string;
  counts: OccupancyCounts;
  floors: FloorHeat[];
}

export interface OccupancyHeatmap {
  generatedAt: string;
  totals: OccupancyCounts;
  byCategory: Record<RoomCategory, OccupancyCounts>;
  blocks: BlockHeat[];
}

export interface OccupancySummary {
  generatedAt: string;
  totals: OccupancyCounts;
  byCategory: Record<RoomCategory, OccupancyCounts>;
  blocks: (Omit<BlockHeat, "floors"> & { floors: Omit<FloorHeat, "rooms">[] })[];
}

/** Flat inventory snapshot the aggregation runs over. */
export interface OccupancySnapshot {
  blocks: { id: string; name: string; isActive: boolean }[];
  floors: {
    id: string;
    blockId: string;
    floorNumber: number;
    name: string | null;
    isActive: boolean;
  }[];
  rooms: Pick<
    RoomRecord,
    "id" | "floorId" | "roomNumber" | "category" | "acType" | "capacity" | "isActive"
  >[];
  beds: BedRecord[];
  activeAllocations: { bedId: string; studentId: string }[];
}
