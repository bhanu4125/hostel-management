import type { BedStatus } from "./occupancy-types";

/** Editorial heat levels for occupancy rates (0..1). */
export type HeatLevel = "empty" | "low" | "moderate" | "high" | "full";

export function heatLevel(rate: number): HeatLevel {
  if (rate <= 0) return "empty";
  if (rate < 0.5) return "low";
  if (rate < 0.75) return "moderate";
  if (rate < 1) return "high";
  return "full";
}

export const HEAT_LABELS: Record<HeatLevel, string> = {
  empty: "Empty",
  low: "Lightly occupied",
  moderate: "Moderately occupied",
  high: "Nearly full",
  full: "Full",
};

/** Tailwind classes per heat level — warm editorial tints, no blue gradients. */
export const HEAT_CLASSES: Record<HeatLevel, string> = {
  empty: "bg-surface-secondary text-ink-muted",
  low: "bg-success/10 text-success",
  moderate: "bg-warning/15 text-warning",
  high: "bg-accent/15 text-accent-strong",
  full: "bg-accent text-white",
};

export const BED_STATUS_LABELS: Record<BedStatus, string> = {
  VACANT: "Vacant",
  OCCUPIED: "Occupied",
  RESERVED: "Reserved",
  MAINTENANCE: "Maintenance",
};

export const BED_CELL_CLASSES: Record<BedStatus, string> = {
  VACANT: "border-success/40 bg-success/10 text-success",
  OCCUPIED: "border-accent bg-accent text-white",
  RESERVED: "border-warning/50 bg-warning/15 text-warning",
  MAINTENANCE: "border-danger/50 bg-danger/10 text-danger line-through decoration-danger/60",
};

export function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}
