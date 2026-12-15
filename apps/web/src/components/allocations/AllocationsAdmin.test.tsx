import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AllocationsAdmin, type AllocationsAdminProps } from "./AllocationsAdmin";
import type { AllocationView, RoomSwapView, WaitlistEntryView } from "./allocation-types";

const STUDENTS = [
  { id: "stu-1", label: "Asha Rao (asha@example.com)" },
  { id: "stu-2", label: "Bala Dev (bala@example.com)" },
];
const VACANT_BEDS = [
  { id: "bed-9", label: "Room 201 · Bed B1 (single, AC)" },
  { id: "bed-10", label: "Room 202 · Bed B2 (double, Non-AC)" },
];

const ALLOCATION: AllocationView = {
  id: "alloc-1",
  studentId: "stu-1",
  bedId: "bed-1",
  status: "ACTIVE",
  startDate: "2026-07-01T00:00:00.000Z",
  endDate: null,
  studentLabel: "Asha Rao (asha@example.com)",
  bedLabel: "Room 101 · Bed B1 (double, Non-AC)",
};

const WAITLIST_ENTRY: WaitlistEntryView = {
  id: "wl-1",
  studentId: "stu-2",
  category: "DOUBLE",
  acType: "AC",
  status: "WAITING",
  position: 1,
  studentLabel: "Bala Dev (bala@example.com)",
  createdAt: "2026-12-01T00:00:00.000Z",
};

const SWAP: RoomSwapView = {
  id: "swap-1",
  type: "MUTUAL",
  status: "ACCEPTED",
  requesterId: "stu-1",
  partnerId: "stu-2",
  currentBedId: "bed-1",
  targetBedId: "bed-2",
  reason: "Closer to labs",
  rejectionReason: null,
  requesterLabel: "Asha Rao (asha@example.com)",
  partnerLabel: "Bala Dev (bala@example.com)",
  targetBedLabel: "Room 102 · Bed B1 (double, AC)",
};

function renderAdmin(overrides: Partial<AllocationsAdminProps> = {}) {
  const props: AllocationsAdminProps = {
    allocations: [ALLOCATION],
    students: STUDENTS,
    vacantBeds: VACANT_BEDS,
    waitlist: [WAITLIST_ENTRY],
    swaps: [SWAP],
    currentUserId: "warden-1",
    currentUserRole: "WARDEN",
    canAllocate: true,
    canReviewSwaps: true,
    onAssign: vi.fn(),
    onVacate: vi.fn(),
    onTransfer: vi.fn(),
    onJoinWaitlist: vi.fn(),
    onCancelWaitlist: vi.fn(),
    onSubmitSwap: vi.fn(),
    onAcceptSwap: vi.fn(),
    onCancelSwap: vi.fn(),
    onApproveSwap: vi.fn(),
    onRejectSwap: vi.fn(),
    ...overrides,
  };
  render(<AllocationsAdmin {...props} />);
  return props;
}

describe("AllocationsAdmin allocations", () => {
  it("renders allocations and forwards vacate", () => {
    const props = renderAdmin();
    expect(screen.getAllByText("Asha Rao (asha@example.com)").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Room 101 · Bed B1 (double, Non-AC)").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Vacate" }));
    expect(props.onVacate).toHaveBeenCalledWith(ALLOCATION);
  });

  it("assigns a bed through the modal", async () => {
    const props = renderAdmin();
    fireEvent.click(screen.getByRole("button", { name: "Assign bed" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Student"), {
      target: { value: "stu-2" },
    });
    fireEvent.change(within(dialog).getByLabelText("Vacant bed"), {
      target: { value: "bed-10" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Assign bed" }));
    await waitFor(() => {
      expect(props.onAssign).toHaveBeenCalledWith(
        expect.objectContaining({ studentId: "stu-2", bedId: "bed-10" }),
      );
    });
  });

  it("transfers through the modal in transfer mode", async () => {
    const props = renderAdmin();
    fireEvent.click(screen.getByRole("button", { name: "Transfer…" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Move Asha Rao/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Vacant bed"), {
      target: { value: "bed-9" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Transfer" }));
    await waitFor(() => {
      expect(props.onTransfer).toHaveBeenCalledWith(ALLOCATION, "bed-9");
    });
  });

  it("hides allocation actions without allocations:create", () => {
    renderAdmin({ canAllocate: false });
    expect(screen.queryByRole("button", { name: "Assign bed" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Vacate" })).toBeNull();
  });
});

describe("AllocationsAdmin waitlist", () => {
  it("shows queue positions and joins with category + AC preference", async () => {
    const props = renderAdmin();
    expect(screen.getByText("#1")).toBeTruthy();
    expect(screen.getByText("Double · AC")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Waitlist category"), {
      target: { value: "TRIPLE" },
    });
    fireEvent.change(screen.getByLabelText("Waitlist AC preference"), {
      target: { value: "NON_AC" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    await waitFor(() => {
      expect(props.onJoinWaitlist).toHaveBeenCalledWith({ category: "TRIPLE", acType: "NON_AC" });
    });
  });

  it("cancels waitlist entries as warden", () => {
    const props = renderAdmin();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onCancelWaitlist).toHaveBeenCalledWith(WAITLIST_ENTRY);
  });
});

describe("AllocationsAdmin room swaps", () => {
  it("lets the warden approve and reject with a reason", async () => {
    const props = renderAdmin();
    fireEvent.change(screen.getByLabelText("Rejection reason (warden)"), {
      target: { value: "Fee dues pending" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(props.onRejectSwap).toHaveBeenCalledWith(SWAP, "Fee dues pending");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(props.onApproveSwap).toHaveBeenCalledWith(SWAP);
  });

  it("lets the partner accept a mutual swap", () => {
    const pending: RoomSwapView = { ...SWAP, status: "PENDING" };
    const props = renderAdmin({
      swaps: [pending],
      currentUserId: "stu-2",
      currentUserRole: "STUDENT",
      canReviewSwaps: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "Accept swap" }));
    expect(props.onAcceptSwap).toHaveBeenCalledWith(pending);
  });

  it("submits a vacant-bed swap as a student", async () => {
    const props = renderAdmin({
      swaps: [],
      currentUserId: "stu-1",
      currentUserRole: "STUDENT",
      canReviewSwaps: false,
    });
    fireEvent.change(screen.getByLabelText("Swap type"), { target: { value: "VACANT" } });
    fireEvent.change(screen.getByLabelText("Target vacant bed"), {
      target: { value: "bed-9" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit swap request" }));
    await waitFor(() => {
      expect(props.onSubmitSwap).toHaveBeenCalledWith(
        expect.objectContaining({ type: "VACANT", targetBedId: "bed-9" }),
      );
    });
  });
});
