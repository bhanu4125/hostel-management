import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VisitorLogPanel, type VisitorLogPanelProps } from "./VisitorLogPanel";
import type { VisitorView } from "./visitor-types";

const EXPECTED: VisitorView = {
  id: "v1",
  hostId: "stu-1",
  visitorName: "Dad",
  phone: null,
  purpose: "Family visit",
  expectedAt: null,
  idProofType: null,
  idProofNumberMasked: null,
  status: "EXPECTED",
  checkedInAt: null,
  checkedOutAt: null,
  durationMinutes: null,
  hostLabel: "Asha Rao (asha@example.com)",
};

function renderPanel(overrides: Partial<VisitorLogPanelProps> = {}) {
  const props: VisitorLogPanelProps = {
    visitors: [EXPECTED],
    hosts: [
      {
        id: "stu-1",
        fullName: "Asha Rao",
        email: "asha@example.com",
        roomLabel: "Room 101 · Bed B1",
      },
    ],
    canManageGate: true,
    isStudent: false,
    onHostQuery: vi.fn(),
    onCreate: vi.fn(),
    onCheckIn: vi.fn(),
    onCheckOut: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<VisitorLogPanel {...props} />);
  return props;
}

describe("VisitorLogPanel", () => {
  it("searches hosts and registers a visit", async () => {
    const props = renderPanel({ visitors: [] });
    fireEvent.change(screen.getByLabelText("Search host student"), {
      target: { value: "asha" },
    });
    expect(props.onHostQuery).toHaveBeenCalledWith("asha");

    fireEvent.change(screen.getByLabelText("Host student"), { target: { value: "stu-1" } });
    fireEvent.change(screen.getByLabelText("Visitor name"), { target: { value: "Mom" } });
    fireEvent.click(screen.getByRole("button", { name: "Register visit" }));
    await waitFor(() => {
      expect(props.onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ hostId: "stu-1", visitorName: "Mom" }),
      );
    });
  });

  it("checks in through the proof drawer and checks out from the table", async () => {
    const props = renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Check in…" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm check-in" }));
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toContain("ID proof number");
    });

    fireEvent.change(within(dialog).getByLabelText("ID proof number"), {
      target: { value: "Z1234567" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm check-in" }));
    await waitFor(() => {
      expect(props.onCheckIn).toHaveBeenCalledWith(EXPECTED, {
        idProofType: "AADHAAR",
        idProofNumber: "Z1234567",
      });
    });

    const inside: VisitorView = {
      ...EXPECTED,
      status: "CHECKED_IN",
      checkedInAt: "2026-12-15T10:00:00.000Z",
    };
    const second = renderPanel({ visitors: [inside] });
    fireEvent.click(screen.getAllByRole("button", { name: "Check out" })[0] as HTMLElement);
    expect(second.onCheckOut).toHaveBeenCalledWith(inside);
  });

  it("hides gate actions for students and shows the empty log state", () => {
    renderPanel({ canManageGate: false, isStudent: true, visitors: [] });
    expect(screen.queryByLabelText("Search host student")).toBeNull();
    expect(screen.getByText(/No visits logged yet/)).toBeTruthy();
  });
});
