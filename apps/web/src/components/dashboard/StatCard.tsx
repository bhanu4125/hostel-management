import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";

export type StatTone = "accent" | "success" | "warning" | "danger" | "neutral";

const TONE_CHIP: Record<StatTone, string> = {
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  neutral: "bg-surface-secondary text-ink-muted",
};

const TONE_VALUE: Record<StatTone, string> = {
  accent: "text-accent-strong",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  neutral: "text-ink",
};

export interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  icon: ReactNode;
  tone?: StatTone;
  /** Renders a pulsing "Live" chip (auto-refreshing metric). */
  live?: boolean;
  footer?: ReactNode;
}

/** Dashboard KPI card: icon chip, oversized serif value, context line. */
export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "neutral",
  live = false,
  footer,
}: StatCardProps) {
  return (
    <Card className="card-hover p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          {label}
        </p>
        <span
          aria-hidden="true"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${TONE_CHIP[tone]}`}
        >
          {icon}
        </span>
      </div>
      <p
        className={`mt-3 font-serif text-3xl font-semibold tracking-tight tabular-nums ${TONE_VALUE[tone]}`}
      >
        {value}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
        {live ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-success">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-success animate-live-pulse"
            />
            Live
          </span>
        ) : null}
        {sub ? <span>{sub}</span> : null}
      </div>
      {footer}
    </Card>
  );
}
