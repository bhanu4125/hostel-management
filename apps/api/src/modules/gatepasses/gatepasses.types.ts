export type GatePassType = "DAY_OUTING" | "OVERNIGHT" | "HOME_LEAVE";
export type GatePassStatus = "PENDING" | "APPROVED" | "REJECTED" | "USED" | "EXPIRED" | "CANCELLED";

export interface GatePassRecord {
  id: string;
  studentId: string;
  type: GatePassType;
  reason: string;
  destination: string | null;
  exitAt: Date;
  expectedReturnAt: Date;
  actualReturnAt: Date | null;
  status: GatePassStatus;
  approvedById: string | null;
  approvedAt: Date | null;
  approvalRemarks: string | null;
  rejectionReason: string | null;
  checkedOutAt: Date | null;
  checkedOutById: string | null;
  checkedInById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type GatePassView = GatePassRecord;

export interface GatePassListQuery {
  page: number;
  limit: number;
  studentId?: string;
  status?: GatePassStatus;
  type?: GatePassType;
}

export interface GatePassListResult {
  passes: GatePassRecord[];
  total: number;
}

export interface CreateGatePassInput {
  studentId: string;
  type: GatePassType;
  reason: string;
  destination: string | null;
  exitAt: Date;
  expectedReturnAt: Date;
}

export interface Actor {
  id: string;
  role: string;
}

/** Domain-level create input (validator strings are mapped to Dates here). */
export interface CreateGatePassCommand {
  studentId: string;
  type: GatePassType;
  reason: string;
  destination: string | null;
  exitAt: Date;
  expectedReturnAt: Date;
}
