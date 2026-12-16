export type ComplaintCategory =
  | "ELECTRICAL"
  | "PLUMBING"
  | "HOUSEKEEPING"
  | "FURNITURE"
  | "INTERNET"
  | "CLEANLINESS"
  | "MESS"
  | "NOISE"
  | "OTHER";

export type ComplaintStatus = "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type ComplaintPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface ComplaintView {
  id: string;
  studentId: string;
  roomId: string | null;
  blockId: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  assignedToId: string | null;
  slaDueAt: string | null;
  isBreached: boolean;
  overdueMinutes: number;
  escalationLevel: number;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  roomLabel?: string | undefined;
  assigneeLabel?: string | undefined;
}

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  ELECTRICAL: "Electrical",
  PLUMBING: "Plumbing",
  HOUSEKEEPING: "Housekeeping",
  FURNITURE: "Furniture",
  INTERNET: "Wi-Fi / Internet",
  CLEANLINESS: "Cleanliness",
  MESS: "Mess",
  NOISE: "Noise",
  OTHER: "Other",
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  OPEN: "Open",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const STATUS_ORDER: ComplaintStatus[] = [
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

export function formatOverdue(minutes: number): string {
  if (minutes < 60) return `${minutes}m overdue`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m overdue` : `${hours}h overdue`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h overdue`;
}

export function slaCountdownLabel(complaint: ComplaintView, now: Date): string {
  if (complaint.status === "RESOLVED" || complaint.status === "CLOSED" || !complaint.slaDueAt) {
    return complaint.isBreached
      ? `Breached SLA (${formatOverdue(complaint.overdueMinutes)})`
      : "SLA met";
  }
  if (complaint.isBreached) return `SLA breached · ${formatOverdue(complaint.overdueMinutes)}`;
  const ms = new Date(complaint.slaDueAt).getTime() - now.getTime();
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m left on SLA`;
  const hours = Math.floor(mins / 60);
  return hours < 24 ? `${hours}h left on SLA` : `${Math.floor(hours / 24)}d left on SLA`;
}
