export interface BlockRecord {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface FloorRecord {
  id: string;
  blockId: string;
  floorNumber: number;
  name: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Raw counts the repository aggregates from floors/rooms/beds/allocations. */
export interface CapacityCounts {
  floorCount: number;
  roomCount: number;
  bedCount: number;
  occupiedBedCount: number;
}

export interface BlockView extends BlockRecord, CapacityCounts {
  occupancyRate: number;
  vacantBedCount: number;
}

export interface FloorView extends FloorRecord {
  roomCount: number;
  bedCount: number;
  occupiedBedCount: number;
  occupancyRate: number;
  vacantBedCount: number;
}

export interface BlockListQuery {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}

export interface BlockListResult {
  blocks: BlockRecord[];
  total: number;
}

export interface FloorListQuery {
  page: number;
  limit: number;
  blockId?: string;
  isActive?: boolean;
}

export interface FloorListResult {
  floors: FloorRecord[];
  total: number;
}

export interface CreateBlockInput {
  name: string;
  description?: string | null;
}

export interface UpdateBlockInput {
  name?: string;
  description?: string | null;
  isActive?: boolean;
}

export interface CreateFloorInput {
  blockId: string;
  floorNumber: number;
  name?: string | null;
}

export interface UpdateFloorInput {
  floorNumber?: number;
  name?: string | null;
  isActive?: boolean;
}
