import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "./Badge";
import { DataTable, type DataTableColumn } from "./DataTable";

interface RoomRow {
  room: string;
  capacity: number;
  occupied: number;
}

const COLUMNS: DataTableColumn<RoomRow>[] = [
  { key: "room", header: "Room", sortable: true },
  { key: "capacity", header: "Capacity", numeric: true, sortable: true },
  {
    key: "occupied",
    header: "Occupied",
    numeric: true,
    render: (row) => (
      <Badge tone={row.occupied >= row.capacity ? "accent" : "success"}>{row.occupied}</Badge>
    ),
  },
];

const ROWS: RoomRow[] = [
  { room: "B-204", capacity: 2, occupied: 2 },
  { room: "A-101", capacity: 3, occupied: 1 },
  { room: "A-102", capacity: 3, occupied: 3 },
];

function bodyRooms(): string[] {
  return screen
    .getAllByRole("cell")
    .map((cell) => cell.textContent ?? "")
    .filter((text) => /^[A-B]-\d+$/.test(text));
}

describe("DataTable", () => {
  it("renders caption, headers, rows and custom cell renderers", () => {
    render(<DataTable caption="Rooms" columns={COLUMNS} rows={ROWS} rowKey={(r) => r.room} />);
    expect(screen.getByText("Rooms").className).toContain("sr-only");
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    expect(bodyRooms()).toEqual(["B-204", "A-101", "A-102"]);
    // Occupied cells use the Badge renderer (text still visible).
    expect(screen.getAllByText("2")).toHaveLength(2);
  });

  it("sorts strings asc then desc on repeated header clicks", () => {
    render(<DataTable caption="Rooms" columns={COLUMNS} rows={ROWS} rowKey={(r) => r.room} />);
    fireEvent.click(screen.getByRole("button", { name: /Room/ }));
    expect(bodyRooms()).toEqual(["A-101", "A-102", "B-204"]);
    fireEvent.click(screen.getByRole("button", { name: /Room/ }));
    expect(bodyRooms()).toEqual(["B-204", "A-102", "A-101"]);
  });

  it("sorts numeric columns numerically, not lexicographically", () => {
    const rows: RoomRow[] = [
      { room: "A-1", capacity: 10, occupied: 0 },
      { room: "A-2", capacity: 2, occupied: 0 },
    ];
    render(<DataTable caption="Rooms" columns={COLUMNS} rows={rows} rowKey={(r) => r.room} />);
    fireEvent.click(screen.getByRole("button", { name: /Capacity/ }));
    expect(bodyRooms()).toEqual(["A-2", "A-1"]);
  });

  it("shows the empty state across all columns", () => {
    render(<DataTable caption="Rooms" columns={COLUMNS} rows={[]} emptyMessage="No rooms yet." />);
    const cell = screen.getByText("No rooms yet.");
    expect(cell.getAttribute("colspan")).toBe("3");
  });
});
