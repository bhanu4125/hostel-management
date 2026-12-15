"use client";

import { FeedbackTrends } from "./FeedbackTrends";
import { HeadcountForecastCards } from "./HeadcountForecastCards";
import { MenuEditor, type MenuEditorProps } from "./MenuEditor";
import type { FeedbackSummaryView, HeadcountView } from "./manager-types";

export interface MessManagerDashboardProps extends Omit<MenuEditorProps, "entries" | "isLoading"> {
  entries: MenuEditorProps["entries"];
  isLoadingMenus?: boolean;
  forecast: HeadcountView | null;
  forecastDate: string;
  isLoadingForecast?: boolean;
  onForecastDateChange: (date: string) => void;
  feedbackSummary: FeedbackSummaryView | null;
}

/** Mess manager home: schedule editor, production forecast, feedback trends. */
export function MessManagerDashboard({
  entries,
  isLoadingMenus = false,
  forecast,
  forecastDate,
  isLoadingForecast = false,
  onForecastDateChange,
  feedbackSummary,
  ...editorProps
}: MessManagerDashboardProps) {
  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Mess manager</h2>
        <p className="text-sm text-ink-muted">
          Plan the menu, forecast production counts, and watch how students rate the food.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <MenuEditor entries={entries} isLoading={isLoadingMenus} {...editorProps} />
        <div className="flex flex-col gap-6">
          <HeadcountForecastCards
            forecast={forecast}
            date={forecastDate}
            isLoading={isLoadingForecast}
            onDateChange={onForecastDateChange}
          />
          <FeedbackTrends summary={feedbackSummary} />
        </div>
      </div>
    </section>
  );
}
