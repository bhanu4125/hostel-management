import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SecurityScannerConsole, type SecurityScannerConsoleProps } from "./SecurityScannerConsole";
import { initialsOf } from "./StudentGateCard";
import type { GatePreview } from "./gatepass-types";

const PREVIEW: GatePreview = {
  pass: {
    id: "pass-1",
    studentId: "stu-1",
    type: "OVERNIGHT",
    reason: "Family visit",
    destination: "Hyderabad",
    exitAt: "2026-12-16T18:00:00.000Z",
    expectedReturnAt: "2026-12-17T09:00:00.000Z",
    actualReturnAt: null,
    status: "APPROVED",
    checkedOutAt: null,
  },
  direction: "CHECKOUT",
  student: { id: "stu-1", fullName: "Asha Rao", email: "asha@example.com" },
  roomLabel: "Room 101 · Bed B1",
  isLate: false,
  lateMinutes: 0,
};

function renderConsole(overrides: Partial<SecurityScannerConsoleProps> = {}) {
  const props: SecurityScannerConsoleProps = {
    preview: null,
    error: null,
    onScan: vi.fn(),
    onCheckout: vi.fn(),
    onCheckin: vi.fn(),
    onReset: vi.fn(),
    ...overrides,
  };
  render(<SecurityScannerConsole {...props} />);
  return props;
}

describe("initialsOf", () => {
  it("builds a monogram from the first two name parts", () => {
    expect(initialsOf("Asha Rao")).toBe("AR");
    expect(initialsOf("chitra")).toBe("C");
  });
});

describe("SecurityScannerConsole", () => {
  it("verifies a pasted/scanned token and validates empty scans", async () => {
    const props = renderConsole();
    fireEvent.click(screen.getByRole("button", { name: "Verify token" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Paste or scan");
    });

    fireEvent.change(screen.getByLabelText("QR token"), {
      target: { value: "signed.payload.token" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify token" }));
    expect(props.onScan).toHaveBeenCalledWith("signed.payload.token");
  });

  it("shows the instant student card with room and offers check-out", () => {
    const props = renderConsole({ preview: PREVIEW });
    expect(screen.getByText("Asha Rao")).toBeTruthy();
    expect(screen.getByText("AR")).toBeTruthy();
    expect(screen.getByText(/Room 101 · Bed B1/)).toBeTruthy();
    expect(screen.getByText("Ready to check out")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Check-Out Student" }));
    expect(props.onCheckout).toHaveBeenCalledOnce();
  });

  it("offers check-in (with a late warning) for students who are out", () => {
    const late: GatePreview = {
      ...PREVIEW,
      direction: "CHECKIN",
      isLate: true,
      lateMinutes: 95,
      pass: { ...PREVIEW.pass, checkedOutAt: "2026-12-16T18:05:00.000Z" },
    };
    const props = renderConsole({ preview: late });
    expect(screen.getByText(/Late return — 1h 35m overdue/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check-In Student" }));
    expect(props.onCheckin).toHaveBeenCalledOnce();
  });

  it("disables gate actions for completed passes and surfaces API errors", () => {
    const done: GatePreview = { ...PREVIEW, direction: "COMPLETED" };
    renderConsole({ preview: done, error: "Invalid gate pass QR: signature mismatch" });
    expect(screen.getByText(/already completed/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-Out Student" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("signature mismatch");
  });

  it("shows the empty prompt before any scan", () => {
    renderConsole();
    expect(screen.getByText(/No token verified yet/)).toBeTruthy();
  });
});
