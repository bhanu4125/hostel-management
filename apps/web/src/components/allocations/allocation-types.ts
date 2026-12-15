import type { AcType, RoomCategory } from "@/components/inventory/inventory-types";

export interface StudentOption {
  id: string;
  label: string;
}

export interface BedOption {
  id: string;
  label: string;
}

export interface AllocationView {
  id: string;
  studentId: string;
  bedId: string;
  status: "ACTIVE" | "WAITLISTED" | "ENDED" | "CANCELLED";
  startDate: string;
  endDate: string | null;
  studentLabel?: string;
  bedLabel?: string;
}

export interface WaitlistEntryView {
  id: string;
  studentId: string;
  category: RoomCategory;
  acType: AcType | null;
  status: "WAITING" | "PROMOTED" | "CANCELLED";
  position: number | null;
  studentLabel?: string;
  createdAt: string;
}

export interface RoomSwapView {
  id: string;
  type: "MUTUAL" | "VACANT";
  status: "PENDING" | "ACCEPTED" | "APPROVED" | "REJECTED" | "CANCELLED";
  requesterId: string;
  partnerId: string | null;
  currentBedId: string;
  targetBedId: string;
  reason: string | null;
  rejectionReason: string | null;
  requesterLabel?: string;
  partnerLabel?: string | null;
  currentBedLabel?: string;
  targetBedLabel?: string;
}

export interface AssignBedValues {
  studentId: string;
  bedId: string;
  startDate: string;
  notes: string;
}

export interface TransferBedValues {
  newBedId: string;
}
