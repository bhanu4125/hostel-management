import type { AcType, RoomCategory } from "../rooms/rooms.types.js";

export type WaitlistStatus = "WAITING" | "PROMOTED" | "CANCELLED";

export interface WaitlistEntryRecord {
  id: string;
  studentId: string;
  category: RoomCategory;
  acType: AcType | null;
  status: WaitlistStatus;
  promotedBedId: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Queue position is derived (1-based within the category queue), never stored. */
export interface WaitlistView extends WaitlistEntryRecord {
  position: number | null;
}

export interface WaitlistListQuery {
  page: number;
  limit: number;
  status?: WaitlistStatus;
  category?: RoomCategory;
  studentId?: string;
}

export interface WaitlistListResult {
  entries: WaitlistEntryRecord[];
  total: number;
}

export interface JoinWaitlistInput {
  studentId?: string | undefined;
  category: RoomCategory;
  acType?: AcType | null | undefined;
  notes?: string | null | undefined;
}

export interface CreateWaitlistInput {
  studentId: string;
  category: RoomCategory;
  acType: AcType | null;
  notes: string | null;
}

export interface PromotionResult {
  promoted: WaitlistEntryRecord | null;
  allocationId: string | null;
  bedId: string;
}
