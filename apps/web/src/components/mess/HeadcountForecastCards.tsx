"use client";

import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { MEAL_LABELS } from "./mess-types";
import type { HeadcountView } from "./manager-types";

export interface HeadcountForecastCardsProps {
  forecast: HeadcountView | null;
  date: string;
  isLoading?: boolean;
  onDateChange: (date: string) => void;
}

/** Daily production forecast cards: expected diners per meal for a date. */
export function HeadcountForecastCards({
  forecast,
  date,
  isLoading = false,
  onDateChange,
}: HeadcountForecastCardsProps) {
  return (
    <section aria-label="Headcount forecast">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h3 className="font-serif text-xl font-semibold">Headcount forecast</h3>
        <Input
          label="Forecast date"
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
        />
      </div>
      {isLoading ? (
        <p role="status" className="py-8 text-center text-sm text-ink-muted">
          Forecasting headcount…
        </p>
      ) : forecast ? (
        <>
          <p className="mb-3 text-sm text-ink-muted">
            {forecast.activeResidents} active residents · {forecast.onLeaveCount} on approved leave
            · {forecast.date}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {forecast.meals.map((meal) => (
              <div key={meal.mealType} className="rounded-md border border-hairline bg-surface p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {MEAL_LABELS[meal.mealType]}
                  </p>
                  {meal.menuItems ? null : <Badge tone="warning">No menu set</Badge>}
                </div>
                <p className="mt-2 font-serif text-3xl font-semibold tabular-nums">
                  {meal.expectedCount}
                  <span className="ml-2 text-sm font-normal text-ink-muted">expected</span>
                </p>
                <p className="mt-1 text-sm text-ink-muted">{meal.optOutCount} opted out</p>
                <p className="mt-2 line-clamp-2 text-sm">{meal.menuItems ?? "—"}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="py-8 text-center text-sm text-ink-muted">
          No forecast available for this date.
        </p>
      )}
    </section>
  );
}
