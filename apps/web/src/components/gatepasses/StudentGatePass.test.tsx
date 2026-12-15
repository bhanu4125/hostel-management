import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudentGatePass, type StudentGatePassProps } from "./StudentGatePass";
import type { GatePassView } from "./gatepass-types";

const PENDING: GatePassView = {
  id: "pass-1",
  studentId: "stu-1",
  type: "DAY_OUTING",
  reason: "City errand",
  destination: "Market",
  exitAt: "2026-12-16T09:00:00.000Z",
  expectedReturnAt: "2026-12-16T17:00:00.000Z",
  actualReturnAt: null,
  status: "PENDING",
  checkedOutAt: null,
};

const APPROVED: GatePassView = {
  ...PENDING,
  id: "pass-2",
  type: "OVERNIGHT",
  reason: "Family visit",
  destination: "Hyderabad",
  expectedReturnAt: "2026-12-17T09:00:00.000Z",
  status: "APPROVED",
};

function renderPage(overrides: Partial<StudentGatePassProps> = {}) {
  const props: StudentGatePassProps = {
    passes: [PENDING],
    qrIssue: null,
    currentUserId: "stu-1",
    isStudent: true,
    canCreate: true,
    onCreate: vi.fn(),
    onCancel: vi.fn(),
    onShowQr: vi.fn(),
    ...overrides,
  };
  render(<StudentGatePass {...props} />);
  return props;
}

describe("StudentGatePass form", () => {
  it("submits a typed request with ISO instants converted from the pickers", async () => {
    const props = renderPage();
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Family function" } });
    fireEvent.change(screen.getByLabelText("Destination (optional)"), {
      target: { value: "Visakhapatnam" },
    });
    fireEvent.change(screen.getByLabelText("Exit at"), {
      target: { value: "2026-12-20T18:00" },
    });
    fireEvent.change(screen.getByLabelText("Expected return"), {
      target: { value: "2026-12-21T09:00" },
    });
    fireEvent.change(screen.getByLabelText("Pass type"), { target: { value: "OVERNIGHT" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit request" }));

    await waitFor(() => {
      expect(props.onCreate).toHaveBeenCalledTimes(1);
    });
    const values = (props.onCreate as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as {
      type: string;
      exitAt: string;
      expectedReturnAt: string;
    };
    expect(values.type).toBe("OVERNIGHT");
    // 18:00 → next-day 09:00 is a 15h window in any local timezone.
    expect(new Date(values.expectedReturnAt).getTime() - new Date(values.exitAt).getTime()).toBe(
      15 * 3_600_000,
    );
  });

  it("shows per-type hints and validates the reason", async () => {
    renderPage();
    expect(screen.getByText(/Same-day return/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Pass type"), { target: { value: "HOME_LEAVE" } });
    expect(screen.getByText(/At least 24 hours/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Submit request" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("short reason");
    });
  });

  it("hides the form for staff viewers", () => {
    renderPage({ isStudent: false, canCreate: false });
    expect(screen.queryByRole("button", { name: "Submit request" })).toBeNull();
  });
});

describe("StudentGatePass active pass card", () => {
  it("renders the approved pass with its QR token", () => {
    renderPage({
      passes: [APPROVED],
      qrIssue: { pass: APPROVED, qrToken: "abc123.def456", expiresAt: APPROVED.expectedReturnAt },
    });
    expect(screen.getByText(/Overnight pass/)).toBeTruthy();
    expect(screen.getByText("abc123.def456")).toBeTruthy();
    expect(screen.getAllByText("Approved").length).toBeGreaterThan(0);
  });

  it("shows the checked-out state once the student leaves", () => {
    const out: GatePassView = { ...APPROVED, checkedOutAt: "2026-12-16T18:05:00.000Z" };
    renderPage({
      passes: [out],
      qrIssue: { pass: out, qrToken: "tok", expiresAt: out.expectedReturnAt },
    });
    expect(screen.getByText(/checked out/)).toBeTruthy();
    expect(screen.getByText(/Show this token again/)).toBeTruthy();
  });

  it("falls back to a loading notice while the token is fetched", () => {
    renderPage({ passes: [APPROVED], qrIssue: null, isLoadingQr: true });
    expect(screen.getByText(/Preparing your QR token/)).toBeTruthy();
  });
});

describe("StudentGatePass history", () => {
  it("renders status badges, rejection reasons, and row actions", async () => {
    const rejected: GatePassView = {
      ...PENDING,
      id: "pass-3",
      status: "REJECTED",
      rejectionReason: "Exam week",
    };
    const props = renderPage({ passes: [PENDING, APPROVED, rejected] });
    expect(screen.getByText("Pending")).toBeTruthy();
    expect(screen.getAllByText("Approved").length).toBeGreaterThan(0);
    expect(screen.getByText("Exam week")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));
    expect(props.onCancel).toHaveBeenCalledWith(PENDING);
    fireEvent.click(screen.getByRole("button", { name: "View QR" }));
    expect(props.onShowQr).toHaveBeenCalledWith(APPROVED);
  });

  it("shows the empty history state", () => {
    renderPage({ passes: [] });
    expect(screen.getByText(/No gate passes yet/)).toBeTruthy();
  });
});
