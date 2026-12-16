export type VisitorStatus = "EXPECTED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
export type IdProofType = "AADHAAR" | "PASSPORT" | "DRIVING_LICENSE" | "VOTER_ID" | "OTHER";

export interface VisitorView {
  id: string;
  hostId: string;
  visitorName: string;
  phone: string | null;
  purpose: string | null;
  expectedAt: string | null;
  idProofType: IdProofType | null;
  idProofNumberMasked: string | null;
  status: VisitorStatus;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  durationMinutes: number | null;
  hostLabel: string | null;
}

export interface HostSummary {
  id: string;
  fullName: string;
  email: string;
  roomLabel: string | null;
}

export const ID_PROOF_LABELS: Record<IdProofType, string> = {
  AADHAAR: "Aadhaar",
  PASSPORT: "Passport",
  DRIVING_LICENSE: "Driving licence",
  VOTER_ID: "Voter ID",
  OTHER: "Other ID",
};
