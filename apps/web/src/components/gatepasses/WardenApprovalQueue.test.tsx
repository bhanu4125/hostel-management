import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WardenApprovalQueue, type WardenApprovalQueueProps } from "./WardenApprovalQueue";
import type { CurfewAlertView, GatePassView } from "./gatepass-types";
import { formatOverdueMinutes } from "./gatepass-types";

const PENDING: GatePassView = {
  id: "pass-1",
  studentId: "stu-1",
  type: "OVERNIGHT",
  reason: "Family visit",
  destination: "Hyderabad",
  exitAt: "2026-12-16T18:00:00.000Z",
  expectedReturnAt: "2026-12-17T09:00:00.000Z",
  actualReturnAt: null,
  status: "PENDING",
  checkedOutAt: null,
  studentLabel: "Asha Rao (asha@example.com)",
};

const APPROVED: GatePassView = {
  ...PENDING,
  id: "pass-2",
  status: "APPROVED",
  approvalRemarks: "Back by 9am",
  studentLabel: "Bala Dev (bala@example.com)",
};

const ALERT: CurfewAlertView = {
  passId: "pass-3",
  studentId: "stu-3",
  type: "DAY_OUTING",
  kind: "OUT_OVERDUE",
  expectedReturnAt: "2026-12-16T20:00:00.000Z",
  checkedOutAt: "2026-12-16T09:05:00.000Z",
  actualReturnAt: null,
  overdueMinutes: 125,
  studentLabel: "Chitra Sen (chitra@example.com)",
};

function renderQueue(overrides: Partial<WardenApprovalQueueProps> = {}) {
  const props: WardenApprovalQueueProps = {
    pending: [PENDING],
    approved: [APPROVED],
    overdueAlerts: [ALERT],
    onApprove: vi.fn(),
    onReject: vi.fn(),
    ...overrides,
  };
  render(<WardenApprovalQueue {...props} />);
  return props;
}

describe("formatOverdueMinutes", () => {
  it("formats minutes, hours and days", () => {
    expect(formatOverdueMinutes(45)).toBe("45m overdue");
    expect(formatOverdueMinutes(60)).toBe("1h overdue");
    expect(formatOverdueMinutes(125)).toBe("2h 5m overdue");
    expect(formatOverdueMinutes(26 * 60)).toBe("1d 2h overdue");
  });
});

describe("WardenApprovalQueue", () => {
  it("shows pending requests by default with tab counts", () => {
    renderQueue();
    expect(screen.getByRole("tab", { name: "Pending (1)" })).toBeTruthy();
    expect(screen.getByText("Asha Rao (asha@example.com)")).toBeTruthy();
    expect(screen.getByText("Family visit")).toBeTruthy();
  });

  it("approves through the quick-remark modal", async () => {
    const props = renderQueue();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Remarks (optional)"), {
      target: { value: "Back by 10pm" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve pass" }));
    await waitFor(() => {
      expect(props.onApprove).toHaveBeenCalledWith(PENDING, "Back by 10pm");
    });
  });

  it("requires a reason to reject", async () => {
    const props = renderQueue();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject pass" }));
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toContain("short reason");
    });
    expect(props.onReject).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Rejection reason"), {
      target: { value: "Exam week" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject pass" }));
    await waitFor(() => {
      expect(props.onReject).toHaveBeenCalledWith(PENDING, "Exam week");
    });
  });

  it("switches to Approved and Overdue tabs", () => {
    renderQueue();
    fireEvent.click(screen.getByRole("tab", { name: "Approved (1)" }));
    expect(screen.getByText("Bala Dev (bala@example.com)")).toBeTruthy();
    expect(screen.getByText("Back by 9am")).toBeTruthy();
    expect(screen.getByText("Not out yet")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Overdue (1)" }));
    expect(screen.getByText("Chitra Sen (chitra@example.com)")).toBeTruthy();
    expect(screen.getByText("Out — overdue")).toBeTruthy();
    expect(screen.getByText("2h 5m overdue")).toBeTruthy();
  });

  it("shows empty states per tab", () => {
    renderQueue({ pending: [], approved: [], overdueAlerts: [] });
    expect(screen.getByText(/queue is clear/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Overdue (0)" }));
    expect(screen.getByText(/Nobody is overdue/)).toBeTruthy();
  });
});
