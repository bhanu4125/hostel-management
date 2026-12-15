import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudentMessPortal, type StudentMessPortalProps } from "./StudentMessPortal";
import { buildCalendarDays, formatINR, mondayOfISO, previewRebateMinor } from "./mess-types";
import type { ResolvedDayMenu } from "./mess-types";

const WEEK: ResolvedDayMenu[] = [
  {
    date: "2026-12-14",
    dayOfWeek: 1,
    meals: [
      { mealType: "BREAKFAST", items: "Idli", menuId: "m1" },
      { mealType: "LUNCH", items: "Dal rice", menuId: "m2" },
      { mealType: "SNACKS", items: null, menuId: null },
      { mealType: "DINNER", items: "Soup", menuId: "m3" },
    ],
  },
];

function renderPortal(overrides: Partial<StudentMessPortalProps> = {}) {
  const today = "2026-12-14";
  const props: StudentMessPortalProps = {
    week: WEEK,
    weekStart: "2026-12-14",
    days: buildCalendarDays("2026-12-14", [], today),
    rebateSummary: {
      studentId: "stu-1",
      month: "2026-12",
      totalOptOuts: 2,
      countByMeal: { BREAKFAST: 1, LUNCH: 1, SNACKS: 0, DINNER: 0 },
      totalRebateMinor: 10000,
      currency: "INR",
    },
    today,
    canManageMenus: false,
    onPrevWeek: vi.fn(),
    onNextWeek: vi.fn(),
    onApplyOptOuts: vi.fn(),
    onRateMeal: vi.fn(),
    ...overrides,
  };
  render(<StudentMessPortal {...props} />);
  return props;
}

describe("mess date helpers", () => {
  it("computes Monday week starts and rebate previews", () => {
    expect(mondayOfISO("2026-12-20")).toBe("2026-12-14"); // Sunday → previous Monday
    expect(mondayOfISO("2026-12-14")).toBe("2026-12-14"); // Monday stays
    expect(previewRebateMinor(["BREAKFAST", "DINNER"])).toBe(10000);
    expect(formatINR(10000)).toContain("100.00");
  });
});

describe("StudentMessPortal", () => {
  it("renders the weekly menu with missing meals as dashes", () => {
    renderPortal();
    expect(screen.getByText("Idli")).toBeTruthy();
    expect(screen.getByText("Dal rice")).toBeTruthy();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("navigates weeks", () => {
    const props = renderPortal();
    fireEvent.click(screen.getByRole("button", { name: "Next →" }));
    expect(props.onNextWeek).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "← Prev" }));
    expect(props.onPrevWeek).toHaveBeenCalledOnce();
  });

  it("stages opt-outs, previews the rebate, and applies changes", async () => {
    const props = renderPortal();
    // Opt out of Monday lunch (2026-12-14).
    fireEvent.click(screen.getByRole("button", { name: /Lunch on 2026-12-14/ }));
    expect(screen.getByText(/Preview:/)).toBeTruthy();
    // Earned ₹100 + lunch ₹60 = ₹160 preview.
    expect(screen.getByText(/160\.00/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Apply changes" }));
    await waitFor(() => {
      expect(props.onApplyOptOuts).toHaveBeenCalledWith(
        [{ date: "2026-12-14", mealType: "LUNCH" }],
        [],
      );
    });
  });

  it("submits a star rating with meal and comment", async () => {
    const props = renderPortal();
    fireEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    fireEvent.change(screen.getByLabelText("Comment (optional)"), {
      target: { value: "Tasty" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit rating" }));
    await waitFor(() => {
      expect(props.onRateMeal).toHaveBeenCalledWith(
        expect.objectContaining({ mealType: "LUNCH", rating: 4, comment: "Tasty" }),
      );
    });
  });

  it("validates rating presence before submitting", async () => {
    renderPortal();
    fireEvent.click(screen.getByRole("button", { name: "Submit rating" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("star rating");
    });
  });

  it("shows the manager link only to menu managers", () => {
    renderPortal({ canManageMenus: true });
    const link = screen.getByRole("link", { name: /Mess manager dashboard/ });
    expect(link.getAttribute("href")).toBe("/dashboard/mess/manage");
  });
});
