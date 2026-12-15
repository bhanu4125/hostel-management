"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { MEAL_LABELS, formatINR, previewRebateMinor } from "./mess-types";
import type { CalendarDay, MealType } from "./mess-types";

export interface OptOutChange {
  date: string;
  mealType: MealType;
}

export interface OptOutCalendarProps {
  days: CalendarDay[];
  /** Rebate already earned this month (from the API summary), in paise. */
  monthEarnedMinor: number;
  monthLabel: string;
  onApply: (additions: OptOutChange[], removals: OptOutChange[]) => void;
}

function keyOf(date: string, mealType: MealType): string {
  return `${date}:${mealType}`;
}

/**
 * Week calendar of meal opt-out toggles. Selections are staged locally and
 * applied in one go; the rebate preview updates instantly from the staged
 * set (server recomputes authoritatively on save).
 */
export function OptOutCalendar({
  days,
  monthEarnedMinor,
  monthLabel,
  onApply,
}: OptOutCalendarProps) {
  const initial = useMemo(() => {
    const set = new Set<string>();
    for (const day of days) {
      for (const meal of day.meals) {
        if (meal.optedOut) set.add(keyOf(day.date, meal.mealType));
      }
    }
    return set;
  }, [days]);

  const [pending, setPending] = useState<Set<string>>(initial);

  const additions: OptOutChange[] = [];
  const removals: OptOutChange[] = [];
  for (const day of days) {
    for (const meal of day.meals) {
      const key = keyOf(day.date, meal.mealType);
      const nowOn = pending.has(key);
      if (nowOn && !initial.has(key)) additions.push({ date: day.date, mealType: meal.mealType });
      if (!nowOn && initial.has(key)) removals.push({ date: day.date, mealType: meal.mealType });
    }
  }

  const pendingMeals = additions.map((a) => a.mealType);
  const removedMeals = removals.map((a) => a.mealType);
  const previewDelta = previewRebateMinor(pendingMeals) - previewRebateMinor(removedMeals);

  function toggle(date: string, mealType: MealType): void {
    setPending((current) => {
      const next = new Set(current);
      const key = keyOf(date, mealType);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const hasChanges = additions.length + removals.length > 0;

  return (
    <section aria-label="Meal opt-out calendar">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl font-semibold">Opt out of meals</h3>
          <p className="text-sm text-ink-muted">
            Cuts must be made before each meal&apos;s cutoff. Rebates land on your mess bill.
          </p>
        </div>
        <div className="text-right text-sm">
          <p>
            Earned in {monthLabel}:{" "}
            <span className="font-semibold">{formatINR(monthEarnedMinor)}</span>
          </p>
          {hasChanges ? (
            <p className="text-ink-muted">
              Preview: {formatINR(monthEarnedMinor + previewDelta)}{" "}
              {previewDelta >= 0 ? `(+)` : `(${formatINR(previewDelta).replace("-", "−")})`}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-7">
        {days.map((day) => (
          <div
            key={day.date}
            className={`rounded-md border border-hairline bg-surface p-3 ${day.isPast ? "opacity-60" : ""}`}
          >
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {day.label}
            </p>
            <div className="flex flex-col gap-1.5">
              {day.meals.map((meal) => {
                const on = pending.has(keyOf(day.date, meal.mealType));
                return (
                  <button
                    key={meal.mealType}
                    type="button"
                    disabled={day.isPast}
                    aria-pressed={on}
                    aria-label={`${MEAL_LABELS[meal.mealType]} on ${day.date}${on ? " — opted out" : ""}`}
                    onClick={() => toggle(day.date, meal.mealType)}
                    className={`rounded-sm border px-2 py-1.5 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed ${
                      on
                        ? "border-accent/50 bg-accent/10 text-accent-strong"
                        : "border-hairline bg-surface text-ink hover:bg-surface-secondary"
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      {MEAL_LABELS[meal.mealType]}
                      {on ? <Badge tone="accent">Cut</Badge> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" disabled={!hasChanges} onClick={() => onApply(additions, removals)}>
          Apply changes
        </Button>
        <span className="text-sm text-ink-muted" role="status">
          {hasChanges
            ? `${additions.length} to cut, ${removals.length} to restore — preview ${formatINR(Math.abs(previewDelta))}`
            : "No pending changes"}
        </span>
      </div>
    </section>
  );
}
