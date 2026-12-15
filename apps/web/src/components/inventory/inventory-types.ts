export type RoomCategory = "SINGLE" | "DOUBLE" | "TRIPLE";
export type AcType = "AC" | "NON_AC";
export type BedStatus = "VACANT" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";

export interface BlockView {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  floorCount: number;
  roomCount: number;
  bedCount: number;
  occupiedBedCount: number;
  vacantBedCount: number;
  occupancyRate: number;
}

export interface FloorView {
  id: string;
  blockId: string;
  floorNumber: number;
  name: string | null;
  isActive: boolean;
  roomCount: number;
  bedCount: number;
  occupiedBedCount: number;
  vacantBedCount: number;
  occupancyRate: number;
}

export interface BedCounts {
  total: number;
  vacant: number;
  occupied: number;
  reserved: number;
  maintenance: number;
}

export interface RoomView {
  id: string;
  floorId: string;
  roomNumber: string;
  roomType: string;
  category: RoomCategory;
  acType: AcType;
  capacity: number;
  isActive: boolean;
  bedCounts: BedCounts;
}

export interface BedView {
  id: string;
  roomId: string;
  bedNumber: string;
  label: string | null;
  assetTag: string | null;
  status: BedStatus;
  maintenanceReason: string | null;
  isActive: boolean;
}

export const CATEGORY_LABELS: Record<RoomCategory, string> = {
  SINGLE: "Single",
  DOUBLE: "Double",
  TRIPLE: "Triple",
};

export const CAPACITY_BY_CATEGORY: Record<RoomCategory, number> = {
  SINGLE: 1,
  DOUBLE: 2,
  TRIPLE: 3,
};

export function formatOccupancyRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}
