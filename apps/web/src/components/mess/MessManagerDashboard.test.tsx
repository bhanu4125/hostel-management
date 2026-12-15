import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MessManagerDashboard, type MessManagerDashboardProps } from "./MessManagerDashboard";
import type { FeedbackSummaryView, HeadcountView, MessMenuEntryView } from "./manager-types";

const ENTRY: MessMenuEntryView = {
  id: "menu-1",
  dayOfWeek: 1,
  mealType: "BREAKFAST",
  specialDate: null,
  items: "Idli, sambar",
  effectiveFrom: null,
  effectiveTo: null,
  isActive: true,
};

const FORECAST: HeadcountView = {
  date: "2026-12-20",
  generatedAt: "2026-12-19T20:00:00.000Z",
  activeResidents: 120,
  onLeaveCount: 8,
  meals: [
    { mealType: "BREAKFAST", expectedCount: 100, optOutCount: 12, menuItems: "Idli", menuId: "m1" },
    { mealType: "LUNCH", expectedCount: 105, optOutCount: 7, menuItems: null, menuId: null },
    { mealType: "SNACKS", expectedCount: 112, optOutCount: 0, menuItems: "Samosa", menuId: "m3" },
    { mealType: "DINNER", expectedCount: 98, optOutCount: 14, menuItems: "Soup", menuId: "m4" },
  ],
};

const SUMMARY: FeedbackSummaryView = {
  from: "2026-11-21",
  to: "2026-12-20",
  overall: { count: 42, averageRating: 3.8 },
  byMeal: {
    BREAKFAST: {
      count: 10,
      averageRating: 4.2,
      distribution: { "5": 4, "4": 4, "3": 2, "2": 0, "1": 0 },
    },
    LUNCH: {
      count: 12,
      averageRating: 3.5,
      distribution: { "5": 2, "4": 4, "3": 4, "2": 2, "1": 0 },
    },
    SNACKS: {
      count: 8,
      averageRating: 4.0,
      distribution: { "5": 3, "4": 3, "3": 2, "2": 0, "1": 0 },
    },
    DINNER: {
      count: 12,
      averageRating: 3.2,
      distribution: { "5": 1, "4": 3, "3": 5, "2": 2, "1": 1 },
    },
  },
  trend: [
    { date: "2026-12-18", averageRating: 3.6, count: 5 },
    { date: "2026-12-19", averageRating: 4.1, count: 6 },
  ],
};

function renderDashboard(overrides: Partial<MessManagerDashboardProps> = {}) {
  const props: MessManagerDashboardProps = {
    entries: [ENTRY],
    forecast: FORECAST,
    forecastDate: "2026-12-20",
    onForecastDateChange: vi.fn(),
    feedbackSummary: SUMMARY,
    onCreate: vi.fn(),
    onUpdate: vi.fn(),
    onDeactivate: vi.fn(),
    ...overrides,
  };
  render(<MessManagerDashboard {...props} />);
  return props;
}

describe("MessManagerDashboard menu editor", () => {
  it("creates a weekly entry from the form", async () => {
    const props = renderDashboard({ entries: [] });
    fireEvent.change(screen.getByLabelText("Items"), { target: { value: "Upma" } });
    fireEvent.click(screen.getByRole("button", { name: "Add menu entry" }));
    await waitFor(() => {
      expect(props.onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ items: "Upma", mealType: "BREAKFAST", dayOfWeek: 1 }),
      );
    });
  });

  it("switches to special-date mode and submits the date", async () => {
    const props = renderDashboard({ entries: [] });
    fireEvent.click(screen.getByRole("radio", { name: "Special date" }));
    fireEvent.change(screen.getByLabelText("Special date"), { target: { value: "2026-12-25" } });
    fireEvent.change(screen.getByLabelText("Items"), { target: { value: "Festive lunch" } });
    fireEvent.click(screen.getByRole("button", { name: "Add menu entry" }));
    await waitFor(() => {
      expect(props.onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ specialDate: "2026-12-25", items: "Festive lunch" }),
      );
    });
  });

  it("edits an existing entry and deactivates entries", async () => {
    const props = renderDashboard();
    expect(screen.getByText("Weekly · Monday")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Items"), { target: { value: "Dosa" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      expect(props.onUpdate).toHaveBeenCalledWith(
        ENTRY,
        expect.objectContaining({ items: "Dosa" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(props.onDeactivate).toHaveBeenCalledWith(ENTRY);
  });
});

describe("MessManagerDashboard forecast & trends", () => {
  it("renders headcount cards and reacts to date changes", () => {
    const props = renderDashboard();
    expect(screen.getByText(/120 active residents/)).toBeTruthy();
    expect(screen.getByText("100")).toBeTruthy();
    expect(screen.getByText(/No menu set/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Forecast date"), {
      target: { value: "2026-12-21" },
    });
    expect(props.onForecastDateChange).toHaveBeenCalledWith("2026-12-21");
  });

  it("renders feedback averages and trend points", () => {
    renderDashboard();
    expect(screen.getByText("3.8")).toBeTruthy();
    expect(screen.getByText(/4\.2 · 10 ratings/)).toBeTruthy();
    expect(screen.getByText(/2026-12-19/)).toBeTruthy();
  });

  it("shows empty states without data", () => {
    renderDashboard({
      entries: [],
      forecast: null,
      feedbackSummary: {
        from: "2026-11-21",
        to: "2026-12-20",
        overall: { count: 0, averageRating: 0 },
        byMeal: {
          BREAKFAST: { count: 0, averageRating: 0, distribution: {} },
          LUNCH: { count: 0, averageRating: 0, distribution: {} },
          SNACKS: { count: 0, averageRating: 0, distribution: {} },
          DINNER: { count: 0, averageRating: 0, distribution: {} },
        },
        trend: [],
      },
    });
    expect(screen.getByText(/No menu entries yet/)).toBeTruthy();
    expect(screen.getByText(/No forecast available/)).toBeTruthy();
    expect(screen.getByText(/No ratings in this period/)).toBeTruthy();
  });
});
