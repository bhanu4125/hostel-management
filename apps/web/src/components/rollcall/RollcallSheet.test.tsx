import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RollcallSheet, type RollcallSheetProps } from "./RollcallSheet";

function renderSheet(overrides: Partial<RollcallSheetProps> = {}) {
  const props: RollcallSheetProps = {
    floors: [{ id: "floor-1", label: "Rosewood — Floor 1" }],
    floorId: "floor-1",
    date: "2026-12-20",
    residents: [
      { studentId: "s1", label: "Asha Rao (asha@example.com)", roomLabel: "Room 101 · Bed B1" },
      { studentId: "s2", label: "Bala Dev (bala@example.com)", roomLabel: "Room 101 · Bed B2" },
      { studentId: "s3", label: "Chitra Sen (chitra@example.com)", roomLabel: "Room 101 · Bed B3" },
    ],
    records: [
      {
        id: "r1",
        date: "2026-12-20",
        floorId: "floor-1",
        studentId: "s1",
        status: "PRESENT",
        remarks: null,
      },
    ],
    summary: {
      date: "2026-12-20",
      floors: [],
      totals: { totalResidents: 3, present: 1, onLeave: 0, absent: 0, unmarked: 2 },
    },
    onFloorChange: vi.fn(),
    onDateChange: vi.fn(),
    onSave: vi.fn(),
    ...overrides,
  };
  render(<RollcallSheet {...props} />);
  return props;
}

describe("RollcallSheet", () => {
  it("prefills from saved records and saves only marked students", async () => {
    const props = renderSheet();
    // s1 prefilled PRESENT from records.
    expect((screen.getByLabelText(/Attendance for Asha Rao/) as HTMLSelectElement).value).toBe(
      "PRESENT",
    );

    fireEvent.change(screen.getByLabelText(/Attendance for Bala Dev/), {
      target: { value: "ABSENT" },
    });
    fireEvent.change(screen.getByLabelText(/Attendance for Chitra Sen/), {
      target: { value: "ON_LEAVE" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save roll-call" }));
    await waitFor(() => {
      expect(props.onSave).toHaveBeenCalledWith([
        { studentId: "s1", status: "PRESENT" },
        { studentId: "s2", status: "ABSENT" },
        { studentId: "s3", status: "ON_LEAVE" },
      ]);
    });
  });

  it("shows summary totals and reacts to floor/date changes", () => {
    const props = renderSheet();
    expect(screen.getByText("Present 1")).toBeTruthy();
    expect(screen.getByText("Unmarked 2")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-21" } });
    expect(props.onDateChange).toHaveBeenCalledWith("2026-12-21");
  });

  it("shows the empty-residents state", () => {
    renderSheet({ residents: [], records: [], summary: null });
    expect(screen.getByText(/No active residents/)).toBeTruthy();
  });
});
