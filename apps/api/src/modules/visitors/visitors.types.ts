export type VisitorStatus = "EXPECTED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
export type IdProofType = "AADHAAR" | "PASSPORT" | "DRIVING_LICENSE" | "VOTER_ID" | "OTHER";

export interface VisitorRecord {
  id: string;
  hostId: string;
  visitorName: string;
  phone: string | null;
  purpose: string | null;
  expectedAt: Date | null;
  idProofType: IdProofType | null;
  idProofNumberMasked: string | null;
  status: VisitorStatus;
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface VisitorView extends VisitorRecord {
  hostLabel: string | null;
  durationMinutes: number | null;
}

export interface VisitorListQuery {
  page: number;
  limit: number;
  hostId?: string;
  status?: VisitorStatus;
  from?: Date;
  to?: Date;
}

export interface VisitorListResult {
  visitors: VisitorRecord[];
  total: number;
}

export interface HostSummary {
  id: string;
  fullName: string;
  email: string;
  roomLabel: string | null;
}

export interface CreateVisitorInput {
  hostId: string;
  visitorName: string;
  phone: string | null;
  purpose: string | null;
  expectedAt: Date | null;
  idProofType: IdProofType | null;
  idProofNumber: string | null;
}

export interface Actor {
  id: string;
  role: string;
}
