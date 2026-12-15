export type GatePassType = "DAY_OUTING" | "OVERNIGHT" | "HOME_LEAVE";
export type GatePassStatus = "PENDING" | "APPROVED" | "REJECTED" | "USED" | "EXPIRED" | "CANCELLED";

export interface GatePassView {
  id: string;
  studentId: string;
  type: GatePassType;
  reason: string;
  destination: string | null;
  exitAt: string;
  expectedReturnAt: string;
  actualReturnAt: string | null;
  status: GatePassStatus;
  checkedOutAt: string | null;
  approvalRemarks?: string | null;
  rejectionReason?: string | null;
  studentLabel?: string;
}

export interface QrIssueView {
  pass: GatePassView;
  qrToken: string;
  expiresAt: string;
}

export const TYPE_LABELS: Record<GatePassType, string> = {
  DAY_OUTING: "Day outing",
  OVERNIGHT: "Overnight",
  HOME_LEAVE: "Home leave",
};

export const TYPE_HINTS: Record<GatePassType, string> = {
  DAY_OUTING: "Same-day return, between 1 and 12 hours.",
  OVERNIGHT: "Returns on a later day, up to 48 hours.",
  HOME_LEAVE: "At least 24 hours, up to 14 days.",
};

export function formatWindow(pass: GatePassView): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString([], {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  return `${fmt(pass.exitAt)} → ${fmt(pass.expectedReturnAt)}`;
}
