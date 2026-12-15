export type RoomCategory = "SINGLE" | "DOUBLE" | "TRIPLE";
export type AcType = "AC" | "NON_AC";
export type BedStatus = "VACANT" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";

export interface RoomRecord {
  id: string;
  floorId: string;
  roomNumber: string;
  roomType: string;
  category: RoomCategory;
  acType: AcType;
  capacity: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BedRecord {
  id: string;
  roomId: string;
  bedNumber: string;
  label: string | null;
  assetTag: string | null;
  status: BedStatus;
  maintenanceReason: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Per-room bed tally, maintained from Bed.status by the adapters. */
export interface BedCounts {
  total: number;
  vacant: number;
  occupied: number;
  reserved: number;
  maintenance: number;
}

export interface RoomView extends RoomRecord {
  bedCounts: BedCounts;
}

export interface RoomListQuery {
  page: number;
  limit: number;
  floorId?: string;
  category?: RoomCategory;
  acType?: AcType;
  isActive?: boolean;
  search?: string;
}

export interface RoomListResult {
  rooms: RoomRecord[];
  total: number;
}

export interface BedListQuery {
  page: number;
  limit: number;
  roomId?: string;
  status?: BedStatus;
  isActive?: boolean;
}

export interface BedListResult {
  beds: BedRecord[];
  total: number;
}

export interface CreateRoomInput {
  floorId: string;
  roomNumber: string;
  category: RoomCategory;
  acType: AcType;
  capacity?: number;
  roomType?: string;
}

export interface UpdateRoomInput {
  roomNumber?: string;
  category?: RoomCategory;
  acType?: AcType;
  capacity?: number;
  roomType?: string;
  isActive?: boolean;
}

export interface CreateBedInput {
  roomId: string;
  bedNumber: string;
  label?: string | null;
  assetTag?: string | null;
}

export interface UpdateBedInput {
  bedNumber?: string;
  label?: string | null;
  assetTag?: string | null;
  isActive?: boolean;
}
