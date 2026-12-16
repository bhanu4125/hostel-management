import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MaintenancePortal, type MaintenancePortalProps } from "./MaintenancePortal";
import type { ComplaintView } from "./complaint-types";

const TECHS = [
  { id: "tech-1", label: "Tech One (tech@example.com)" },
  { id: "tech-2", label: "Tech Two (tech2@example.com)" },
];

function ticket(overrides: Partial<ComplaintView>): ComplaintView {
  return {
    id: "c1",
    studentId: "stu-1",
    roomId: null,
    blockId: null,
    category: "ELECTRICAL",
    title: "Fan broken",
    description: "Fan stopped",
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
    ...overrides,
  };
}

function renderPortal(overrides: Partial<MaintenancePortalProps> = {}) {
  const props: MaintenancePortalProps = {
    complaints: [
      ticket({ id: "mine-1", assignedToId: "tech-1", status: "ASSIGNED", title: "My fan fix" }),
      ticket({ id: "open-1", status: "OPEN", title: "Unassigned leak", category: "PLUMBING" }),
    ],
    breaches: [
      ticket({
        id: "breach-1",
        title: "Sparking socket",
        status: "IN_PROGRESS",
        assignedToId: "tech-1",
        isBreached: true,
        overdueMinutes: 300,
        escalationLevel: 3,
      }),
    ],
    technicians: TECHS,
    currentUserId: "tech-1",
    canAssign: true,
    onAssign: vi.fn(),
    onStart: vi.fn(),
    onResolve: vi.fn(),
    onReopen: vi.fn(),
    ...overrides,
  };
  render(<MaintenancePortal {...props} />);
  return props;
}

describe("MaintenancePortal queues", () => {
  it("defaults to my queue and switches to the open queue", () => {
    renderPortal();
    expect(screen.getByText("My fan fix")).toBeTruthy();
    expect(screen.queryByText("Unassigned leak")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: /Open queue/ }));
    expect(screen.getByText("Unassigned leak")).toBeTruthy();
  });

  it("assigns a technician through the drawer", async () => {
    const props = renderPortal();
    fireEvent.click(screen.getByRole("tab", { name: /Open queue/ }));
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Technician"), {
      target: { value: "tech-2" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Assign technician" }));
    await waitFor(() => {
      expect(props.onAssign).toHaveBeenCalledWith(
        expect.objectContaining({ id: "open-1" }),
        "tech-2",
      );
    });
  });

  it("starts work directly and resolves through the drawer with notes validation", async () => {
    const props = renderPortal();
    fireEvent.click(screen.getByRole("button", { name: "Start work" }));
    expect(props.onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "mine-1" }));

    const inProgress = ticket({ id: "mine-1", assignedToId: "tech-1", status: "IN_PROGRESS" });
    const { unmount } = render(
      <MaintenancePortal
        complaints={[inProgress]}
        breaches={[]}
        technicians={TECHS}
        currentUserId="tech-1"
        canAssign
        onAssign={vi.fn()}
        onStart={vi.fn()}
        onResolve={props.onResolve}
        onReopen={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Resolve…" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark resolved" }));
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toContain(
        "Resolution notes are required",
      );
    });
    fireEvent.change(within(dialog).getByLabelText("Resolution notes"), {
      target: { value: "Replaced motor" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark resolved" }));
    await waitFor(() => {
      expect(props.onResolve).toHaveBeenCalledWith(
        expect.objectContaining({ id: "mine-1" }),
        "Replaced motor",
      );
    });
    unmount();
  });
});

describe("MaintenancePortal breach overview", () => {
  it("shows escalation levels and overdue durations", () => {
    renderPortal();
    fireEvent.click(screen.getByRole("tab", { name: /SLA breaches/ }));
    expect(screen.getByText("Sparking socket")).toBeTruthy();
    expect(screen.getByText("L3 · Critical")).toBeTruthy();
    expect(screen.getByText("5h overdue")).toBeTruthy();
  });

  it("shows the all-clear breach state", () => {
    renderPortal({ breaches: [] });
    fireEvent.click(screen.getByRole("tab", { name: /SLA breaches/ }));
    expect(screen.getByText(/No SLA breaches/)).toBeTruthy();
  });
});
