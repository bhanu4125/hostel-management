"use client";

import Link from "next/link";
import { MealRatingForm } from "./MealRatingForm";
import { OptOutCalendar, type OptOutChange } from "./OptOutCalendar";
import { WeeklyMenuView } from "./WeeklyMenuView";
import type { CalendarDay, MealType, RebateSummary, ResolvedDayMenu } from "./mess-types";
import { formatINR } from "./mess-types";

export interface StudentMessPortalProps {
  week: ResolvedDayMenu[];
  weekStart: string;
  days: CalendarDay[];
  rebateSummary: RebateSummary | null;
  today: string;
  canManageMenus: boolean;
  isLoading?: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onApplyOptOuts: (additions: OptOutChange[], removals: OptOutChange[]) => void;
  onRateMeal: (values: {
    date: string;
    mealType: MealType;
    rating: number;
    comment: string;
  }) => void;
}

/** Student mess home: weekly menu, opt-out calendar with rebate preview, meal rating. */
export function StudentMessPortal({
  week,
  weekStart,
  days,
  rebateSummary,
  today,
  canManageMenus,
  isLoading = false,
  onPrevWeek,
  onNextWeek,
  onApplyOptOuts,
  onRateMeal,
}: StudentMessPortalProps) {
  const monthLabel = today.slice(0, 7);
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Mess &amp; dining</h2>
          <p className="text-sm text-ink-muted">
            This week&apos;s menu, your meal cuts, and rebates earned
            {rebateSummary ? (
              <>
                {" "}
                —{" "}
                <span className="font-medium text-ink">
                  {formatINR(rebateSummary.totalRebateMinor)}
                </span>{" "}
                so far this month
              </>
            ) : null}
            .
          </p>
        </div>
        {canManageMenus ? (
          <Link
            href="/dashboard/mess/manage"
            className="rounded-sm border border-hairline bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
          >
            Mess manager dashboard →
          </Link>
        ) : null}
      </div>

      <WeeklyMenuView
        week={week}
        weekStart={weekStart}
        isLoading={isLoading}
        onPrevWeek={onPrevWeek}
        onNextWeek={onNextWeek}
      />

      <div className="mt-8">
        <OptOutCalendar
          key={`${weekStart}-${rebateSummary?.totalOptOuts ?? 0}`}
          days={days}
          monthEarnedMinor={rebateSummary?.totalRebateMinor ?? 0}
          monthLabel={monthLabel}
          onApply={onApplyOptOuts}
        />
      </div>

      <div className="mt-8 max-w-xl">
        <MealRatingForm defaultDate={today} onSubmit={onRateMeal} />
      </div>
    </section>
  );
}
