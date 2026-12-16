import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExecutiveDashboard, type ExecutiveDashboardProps } from "./ExecutiveDashboard";
import { formatHours } from "./analytics-types";
import type { ExecutiveOverviewView } from "./analytics-types";

describe("formatHours", () => {
  it("formats minutes, hours, and days", () => {
    expect(formatHours(0.5)).toBe("30m");
    expect(formatHours(3)).toBe("3.0h");
    expect(formatHours(50)).toBe("2d 2h");
  });
});

const OVERVIEW: ExecutiveOverviewView = {
  generatedAt: "2026-12-20T12:00:00.000Z",
  windowDays: 30,
  occupancy: {
    totalBeds: 100,
    occupied: 80,
    vacant: 15,
    reserved: 3,
    maintenance: 2,
    occupancyRate: 0.8,
  },
  fees: {
    invoicedMinor: 233_000,
    collectedMinor: 160_000,
    outstandingMinor: 73_000,
    collectionRate: 0.687,
    overdueCount: 1,
    overdueMinor: 73_000,
    byStatus: { PAID: 4, OVERDUE: 1, PARTIALLY_PAID: 2, UNPAID: 3, CANCELLED: 0 },
  },
  complaints: {
    total: 20,
    openCount: 6,
    breachedCount: 2,
    resolvedCount: 14,
    avgResolutionHours: 12.5,
    byPriority: { LOW: 5, MEDIUM: 8, HIGH: 4, URGENT: 3 },
  },
  messTrend: [
    {
      date: "2026-12-18",
      totalExpected: 90,
      byMeal: { BREAKFAST: 80, LUNCH: 90, SNACKS: 85, DINNER: 88 },
    },
    {
      date: "2026-12-19",
      totalExpected: 100,
      byMeal: { BREAKFAST: 88, LUNCH: 100, SNACKS: 95, DINNER: 97 },
    },
    {
      date: "2026-12-20",
      totalExpected: 95,
      byMeal: { BREAKFAST: 84, LUNCH: 95, SNACKS: 90, DINNER: 92 },
    },
  ],
};

function renderDashboard(overrides: Partial<ExecutiveDashboardProps> = {}) {
  const props: ExecutiveDashboardProps = {
    overview: OVERVIEW,
    days: 30,
    onDaysChange: vi.fn(),
    onRefresh: vi.fn(),
    ...overrides,
  };
  render(<ExecutiveDashboard {...props} />);
  return props;
}

describe("ExecutiveDashboard", () => {
  it("renders KPI cards for occupancy, fees, and SLA", () => {
    renderDashboard();
    expect(screen.getByText("80%")).toBeTruthy();
    expect(screen.getByText("69%")).toBeTruthy();
    expect(screen.getByText(/12\.5h/)).toBeTruthy();
    expect(screen.getByText(/2 SLA breaches active/)).toBeTruthy();
    // Fee breakdown table rows.
    expect(screen.getByText("PAID")).toBeTruthy();
    expect(screen.getByText("MEDIUM")).toBeTruthy();
  });

  it("switches the window and refreshes", () => {
    const props = renderDashboard();
    fireEvent.click(screen.getByRole("button", { name: "7d" }));
    expect(props.onDaysChange).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(props.onRefresh).toHaveBeenCalledOnce();
  });

  it("renders one bar per trend point with peak annotation", () => {
    renderDashboard();
    const chart = screen.getByRole("img", { name: /expected mess headcount chart/ });
    expect(chart.children).toHaveLength(3);
    expect(screen.getByText(/peak 100/)).toBeTruthy();
  });

  it("shows loading and empty states", () => {
    const { unmount } = render(
      <ExecutiveDashboard
        overview={null}
        days={30}
        isLoading
        onDaysChange={vi.fn()}
        onRefresh={vi.fn()}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Loading executive analytics");
    unmount();
    renderDashboard({ overview: null });
    expect(screen.getByText(/No analytics available yet/)).toBeTruthy();
  });
});
