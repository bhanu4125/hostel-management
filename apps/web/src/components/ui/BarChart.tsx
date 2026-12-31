"use client";

import { useState } from "react";

export interface BarDatum {
  label: string;
  value: number;
  /** Optional secondary line shown in the hover tooltip. */
  hint?: string;
}

export interface BarChartProps {
  data: BarDatum[];
  ariaLabel: string;
  formatValue?: (value: number) => string;
  /** Chart body height in pixels. */
  height?: number;
  emptyMessage?: string;
}

/**
 * Interactive bar chart: hover or keyboard-focus a bar to pin a tooltip
 * with the exact value. Pure DOM/CSS (no chart dependency), fully
 * responsive, and announced per-bar for screen readers.
 */
export function BarChart({
  data,
  ariaLabel,
  formatValue = (value) => String(value),
  height = 200,
  emptyMessage = "No data in this window yet.",
}: BarChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (data.length === 0) {
    return <p className="py-10 text-center text-sm text-ink-muted">{emptyMessage}</p>;
  }

  const max = Math.max(1, ...data.map((datum) => datum.value));
  const active = activeIndex !== null ? data[activeIndex] : null;

  return (
    <div className="relative">
      {active && activeIndex !== null ? (
        <div
          role="status"
          className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full animate-scale-in rounded-md border border-hairline bg-surface px-3 py-2 text-xs shadow-md"
          style={{ left: `${((activeIndex + 0.5) / data.length) * 100}%` }}
        >
          <p className="font-semibold text-ink">{active.label}</p>
          <p className="tabular-nums text-ink-muted">{formatValue(active.value)}</p>
          {active.hint ? <p className="text-ink-muted">{active.hint}</p> : null}
        </div>
      ) : null}
      <div role="group" aria-label={ariaLabel} className="flex items-end gap-1" style={{ height }}>
        {data.map((datum, index) => (
          <button
            key={datum.label}
            type="button"
            aria-label={`${datum.label}: ${formatValue(datum.value)}`}
            onMouseEnter={() => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(null)}
            onFocus={() => setActiveIndex(index)}
            onBlur={() => setActiveIndex(null)}
            className={`min-w-0 flex-1 rounded-t-sm transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
              activeIndex === index ? "bg-accent-strong" : "bg-accent/70 hover:bg-accent"
            }`}
            style={{ height: `${Math.max(4, (datum.value / max) * 100)}%` }}
          />
        ))}
      </div>
      <p className="mt-2 flex justify-between text-[11px] tabular-nums text-ink-muted">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </p>
    </div>
  );
}
