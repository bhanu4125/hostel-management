import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudentComplaints, type StudentComplaintsProps } from "./StudentComplaints";
import type { ComplaintView } from "./complaint-types";
import { slaCountdownLabel } from "./complaint-types";

const OPEN: ComplaintView = {
  id: "c1",
  studentId: "stu-1",
  roomId: "room-1",
  blockId: null,
  category: "ELECTRICAL",
  title: "Fan stopped",
  description: "Ceiling fan stopped working",
  status: "OPEN",
  priority: "HIGH",
  assignedToId: null,
  slaDueAt: "2026-12-15T20:00:00.000Z",
  isBreached: false,
  overdueMinutes: 0,
  escalationLevel: 0,
  resolutionNotes: null,
  resolvedAt: null,
  closedAt: null,
  roomLabel: "Room 101",
};

const BREACHED: ComplaintView = {
  ...OPEN,
  id: "c2",
  title: "Wi-Fi down",
  category: "INTERNET",
  status: "IN_PROGRESS",
  slaDueAt: "2026-12-15T09:00:00.000Z",
  isBreached: true,
  overdueMinutes: 125,
  escalationLevel: 2,
  assigneeLabel: "Tech One",
};

const RESOLVED: ComplaintView = {
  ...OPEN,
  id: "c3",
  title: "Leaking tap",
  category: "PLUMBING",
  status: "RESOLVED",
  resolutionNotes: "Replaced washer",
  resolvedAt: "2026-12-15T15:00:00.000Z",
};

function renderPage(overrides: Partial<StudentComplaintsProps> = {}) {
  const props: StudentComplaintsProps = {
    complaints: [OPEN],
    rooms: [{ id: "room-1", label: "Room 101" }],
    onCreate: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<StudentComplaints {...props} />);
  return props;
}

describe("slaCountdownLabel", () => {
  it("shows time left, breach duration, and terminal states", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    expect(slaCountdownLabel(OPEN, now)).toContain("left on SLA");
    expect(slaCountdownLabel(BREACHED, now)).toContain("SLA breached");
    expect(slaCountdownLabel(BREACHED, now)).toContain("2h 5m overdue");
    expect(slaCountdownLabel(RESOLVED, now)).toBe("SLA met");
  });
});

describe("StudentComplaints form", () => {
  it("submits a categorized ticket with room and priority", async () => {
    const props = renderPage();
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "INTERNET" } });
    fireEvent.change(screen.getByLabelText("Priority"), { target: { value: "URGENT" } });
    fireEvent.change(screen.getByLabelText("Room (optional)"), { target: { value: "room-1" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Wi-Fi dead" } });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "No connectivity since morning" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit ticket" }));
    await waitFor(() => {
      expect(props.onCreate).toHaveBeenCalledWith({
        category: "INTERNET",
        priority: "URGENT",
        roomId: "room-1",
        title: "Wi-Fi dead",
        description: "No connectivity since morning",
      });
    });
  });

  it("validates title and description before submitting", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Submit ticket" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("short title");
    });
  });
});

describe("StudentComplaints tracker", () => {
  it("shows SLA badges and a status timeline for the selected ticket", async () => {
    renderPage({ complaints: [OPEN, BREACHED, RESOLVED] });
    expect(screen.getAllByText(/left on SLA|overdue/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/SLA breached/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: "Track" })[1] as HTMLElement);
    await waitFor(() => {
      expect(screen.getByText(/Tech One/)).toBeTruthy();
    });
    // Timeline marks OPEN/ASSIGNED/IN_PROGRESS done, RESOLVED pending.
    expect(screen.getAllByText("In progress").length).toBeGreaterThan(0);
  });

  it("offers close only for resolved tickets and calls back", () => {
    const props = renderPage({ complaints: [RESOLVED] });
    fireEvent.click(screen.getByRole("button", { name: "Close ticket" }));
    expect(props.onClose).toHaveBeenCalledWith(RESOLVED);
  });

  it("shows the empty tracker state", () => {
    renderPage({ complaints: [] });
    expect(screen.getByText(/No tickets yet/)).toBeTruthy();
  });
});
