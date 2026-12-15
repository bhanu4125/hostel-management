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

export interface QrIssueResult {
  pass: GatePassRecord;
  qrToken: string;
  expiresAt: Date;
}

export type GateDirection = "CHECKOUT" | "CHECKIN" | "COMPLETED";

export interface GatePreview {
  pass: GatePassRecord;
  direction: GateDirection;
  student: { id: string; fullName: string; email: string } | null;
  roomLabel: string | null;
  isLate: boolean;
  lateMinutes: number;
}

export type CurfewAlertKind = "OUT_OVERDUE" | "EXPIRED_UNUSED" | "LATE_RETURN";

export interface CurfewAlert {
  passId: string;
  studentId: string;
  type: GatePassType;
  kind: CurfewAlertKind;
  expectedReturnAt: Date;
  checkedOutAt: Date | null;
  actualReturnAt: Date | null;
  /** Minutes beyond expectedReturnAt (+grace) for OUT_OVERDUE/LATE_RETURN; 0 for EXPIRED_UNUSED. */
  overdueMinutes: number;
}

export interface ActiveAlertsResult {
  generatedAt: Date;
  active: CurfewAlert[];
  lateReturns: CurfewAlert[];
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
