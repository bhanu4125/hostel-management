import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "warning" | "success" | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-hairline bg-surface-secondary text-ink-muted",
  accent: "border-accent/30 bg-accent/10 text-accent-strong",
  warning: "border-warning/30 bg-warning/10 text-warning",
  success: "border-success/30 bg-success/10 text-success",
  danger: "border-danger/30 bg-danger/10 text-danger",
};

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

/** Small status pill used for allocation, fee and complaint states. */
export function Badge({ tone = "neutral", children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5
        text-xs font-medium leading-5 ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
