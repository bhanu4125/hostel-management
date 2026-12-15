"use client";

import { MEAL_LABELS, MEAL_TYPES } from "./mess-types";
import type { FeedbackSummaryView } from "./manager-types";

/** Feedback trend view: overall + per-meal averages, star distributions, daily trend. */
export function FeedbackTrends({ summary }: { summary: FeedbackSummaryView | null }) {
  if (!summary) {
    return (
      <section aria-label="Feedback trends">
        <h3 className="mb-3 font-serif text-xl font-semibold">Feedback trends</h3>
        <p role="status" className="py-8 text-center text-sm text-ink-muted">
          Loading feedback…
        </p>
      </section>
    );
  }

  if (summary.overall.count === 0) {
    return (
      <section aria-label="Feedback trends">
        <h3 className="mb-3 font-serif text-xl font-semibold">Feedback trends</h3>
        <p className="py-8 text-center text-sm text-ink-muted">
          No ratings in this period yet — trends appear once students start rating meals.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Feedback trends">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h3 className="font-serif text-xl font-semibold">Feedback trends</h3>
        <p className="text-sm text-ink-muted">
          {summary.from} → {summary.to} · {summary.overall.count} ratings
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-md border border-hairline bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Overall average
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold tabular-nums">
            {summary.overall.averageRating.toFixed(1)}
            <span className="ml-1 text-base font-normal text-ink-muted">/ 5</span>
          </p>
          <div className="mt-4 space-y-3">
            {MEAL_TYPES.map((meal) => {
              const stats = summary.byMeal[meal];
              return (
                <div key={meal}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium">{MEAL_LABELS[meal]}</span>
                    <span className="tabular-nums text-ink-muted">
                      {stats.averageRating.toFixed(1)} · {stats.count} ratings
                    </span>
                  </div>
                  <div
                    className="mt-1 space-y-1"
                    aria-label={`${MEAL_LABELS[meal]} rating distribution`}
                  >
                    {[5, 4, 3, 2, 1].map((stars) => {
                      const count = stats.distribution[String(stars)] ?? 0;
                      const pct = stats.count > 0 ? (count / stats.count) * 100 : 0;
                      return (
                        <div key={stars} className="flex items-center gap-2 text-xs text-ink-muted">
                          <span className="w-6 tabular-nums">{stars}★</span>
                          <span className="h-2 flex-1 rounded-full bg-surface-secondary">
                            <span
                              className="block h-2 rounded-full bg-accent"
                              style={{ width: `${pct}%` }}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="w-8 text-right tabular-nums">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-hairline bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Daily trend
          </p>
          <ul className="mt-3 space-y-2">
            {summary.trend.slice(-7).map((point) => (
              <li key={point.date} className="flex items-baseline justify-between text-sm">
                <span className="tabular-nums">{point.date}</span>
                <span className="tabular-nums text-ink-muted">
                  {point.averageRating.toFixed(1)}★ · {point.count} rating
                  {point.count === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
