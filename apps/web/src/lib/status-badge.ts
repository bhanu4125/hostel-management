export type BadgeTone = "success" | "warning" | "danger" | "info" | "neutral";

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  paid: "success",
  resolved: "success",
  active: "success",
  approved: "success",
  pending: "warning",
  in_progress: "info",
  open: "info",
  overdue: "danger",
  rejected: "danger",
  cancelled: "neutral",
};

export function getStatusTone(status: string): BadgeTone {
  return STATUS_TONE_MAP[status.trim().toLowerCase()] ?? "neutral";
}
