import type { AcType, BedStatus, RoomCategory } from "@/components/inventory/inventory-types";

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

export interface OccupancyHeatmapData {
  generatedAt: string;
  totals: OccupancyCounts;
  byCategory: Record<RoomCategory, OccupancyCounts>;
  blocks: BlockHeat[];
}

export type { BedStatus };
