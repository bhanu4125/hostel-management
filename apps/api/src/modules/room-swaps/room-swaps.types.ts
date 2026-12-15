export type RoomSwapType = "MUTUAL" | "VACANT";
export type RoomSwapStatus = "PENDING" | "ACCEPTED" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface RoomSwapRecord {
  id: string;
  type: RoomSwapType;
  status: RoomSwapStatus;
  requesterId: string;
  partnerId: string | null;
  currentBedId: string;
  targetBedId: string;
  reason: string | null;
  rejectionReason: string | null;
  partnerAcceptedAt: Date | null;
  reviewedById: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RoomSwapView = RoomSwapRecord;

export interface RoomSwapListQuery {
  page: number;
  limit: number;
  status?: RoomSwapStatus;
  type?: RoomSwapType;
  /** Restrict to requests involving this student (either side). */
  involvingStudentId?: string;
  requesterId?: string;
  partnerId?: string;
}

export interface RoomSwapListResult {
  requests: RoomSwapRecord[];
  total: number;
}

export interface SubmitRoomSwapInput {
  type: RoomSwapType;
  partnerId?: string | null | undefined;
  targetBedId?: string | null | undefined;
  reason?: string | null | undefined;
}

export interface CreateRoomSwapInput {
  type: RoomSwapType;
  requesterId: string;
  partnerId: string | null;
  currentBedId: string;
  targetBedId: string;
  reason: string | null;
}

export interface ReviewInput {
  reason?: string | undefined;
}
