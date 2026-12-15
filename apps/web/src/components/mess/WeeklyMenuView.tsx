"use client";

import { MEAL_LABELS } from "./mess-types";
import type { ResolvedDayMenu } from "./mess-types";

export interface WeeklyMenuViewProps {
  week: ResolvedDayMenu[];
  weekStart: string;
  isLoading?: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
}

/** Seven-day resolved menu grid (weekly entries + special-date overrides). */
export function WeeklyMenuView({
  week,
  weekStart,
  isLoading = false,
  onPrevWeek,
  onNextWeek,
}: WeeklyMenuViewProps) {
  return (
    <section aria-label="Weekly menu">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-serif text-xl font-semibold">This week&apos;s menu</h3>
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            onClick={onPrevWeek}
            className="rounded-sm border border-hairline bg-surface px-3 py-1.5 font-medium hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
          >
            ← Prev
          </button>
          <span className="text-ink-muted">Week of {weekStart}</span>
          <button
            type="button"
            onClick={onNextWeek}
            className="rounded-sm border border-hairline bg-surface px-3 py-1.5 font-medium hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
          >
            Next →
          </button>
        </div>
      </div>
      {isLoading ? (
        <p role="status" className="py-8 text-center text-sm text-ink-muted">
          Loading menu…
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-7">
          {week.map((day) => (
            <div key={day.date} className="rounded-md border border-hairline bg-surface p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {new Date(`${day.date}T00:00:00Z`).toLocaleDateString([], { weekday: "short" })}{" "}
                {day.date.slice(8)}
              </p>
              <dl className="space-y-2.5">
                {day.meals.map((meal) => (
                  <div key={meal.mealType}>
                    <dt className="text-xs font-medium text-ink-muted">
                      {MEAL_LABELS[meal.mealType]}
                    </dt>
                    <dd className="text-sm">
                      {meal.items ?? <span className="text-ink-muted">—</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
