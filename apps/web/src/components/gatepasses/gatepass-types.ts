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

export type GateDirection = "CHECKOUT" | "CHECKIN" | "COMPLETED";

export interface GatePreview {
  pass: GatePassView;
  direction: GateDirection;
  student: { id: string; fullName: string; email: string } | null;
  roomLabel: string | null;
  isLate: boolean;
  lateMinutes: number;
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

export type CurfewAlertKind = "OUT_OVERDUE" | "EXPIRED_UNUSED" | "LATE_RETURN";

export interface CurfewAlertView {
  passId: string;
  studentId: string;
  type: GatePassType;
  kind: CurfewAlertKind;
  expectedReturnAt: string;
  checkedOutAt: string | null;
  actualReturnAt: string | null;
  overdueMinutes: number;
  studentLabel?: string;
}

export function formatOverdueMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m overdue`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m overdue` : `${hours}h overdue`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h overdue` : `${days}d overdue`;
}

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
