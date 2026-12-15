import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InventoryAdmin, type InventoryAdminProps } from "./InventoryAdmin";
import type { BedView, BlockView, FloorView, RoomView } from "./inventory-types";

const BLOCK: BlockView = {
  id: "block-1",
  name: "Rosewood A",
  description: "North wing",
  isActive: true,
  floorCount: 2,
  roomCount: 20,
  bedCount: 50,
  occupiedBedCount: 25,
  vacantBedCount: 25,
  occupancyRate: 0.5,
};

const FLOOR: FloorView = {
  id: "floor-1",
  blockId: "block-1",
  floorNumber: 1,
  name: "First floor",
  isActive: true,
  roomCount: 7,
  bedCount: 18,
  occupiedBedCount: 9,
  vacantBedCount: 9,
  occupancyRate: 0.5,
};

const ROOM: RoomView = {
  id: "room-1",
  floorId: "floor-1",
  roomNumber: "101",
  roomType: "STANDARD",
  category: "DOUBLE",
  acType: "AC",
  capacity: 2,
  isActive: true,
  bedCounts: { total: 2, vacant: 1, occupied: 1, reserved: 0, maintenance: 0 },
};

const BEDS: BedView[] = [
  {
    id: "bed-1",
    roomId: "room-1",
    bedNumber: "B1",
    label: null,
    assetTag: "BED-001",
    status: "OCCUPIED",
    maintenanceReason: null,
    isActive: true,
  },
  {
    id: "bed-2",
    roomId: "room-1",
    bedNumber: "B2",
    label: null,
    assetTag: "BED-002",
    status: "VACANT",
    maintenanceReason: null,
    isActive: true,
  },
];

function renderInventory(overrides: Partial<InventoryAdminProps> = {}) {
  const props: InventoryAdminProps = {
    blocks: [BLOCK],
    floors: [FLOOR],
    floorOptions: [{ id: "floor-1", label: "Rosewood A — First floor" }],
    rooms: [ROOM],
    selectedBlockId: "",
    selectedRoom: null,
    beds: [],
    filters: { category: "", acType: "", search: "" },
    canManage: true,
    onSelectBlock: vi.fn(),
    onSelectRoom: vi.fn(),
    onFiltersChange: vi.fn(),
    onCreateBlock: vi.fn(),
    onUpdateBlock: vi.fn(),
    onDeactivateBlock: vi.fn(),
    onCreateFloor: vi.fn(),
    onUpdateFloor: vi.fn(),
    onDeactivateFloor: vi.fn(),
    onCreateRoom: vi.fn(),
    onUpdateRoom: vi.fn(),
    onDeactivateRoom: vi.fn(),
    onCreateBed: vi.fn(),
    onToggleMaintenance: vi.fn(),
    ...overrides,
  };
  render(<InventoryAdmin {...props} />);
  return props;
}

describe("InventoryAdmin blocks tab", () => {
  it("renders capacity columns and occupancy percentages", () => {
    renderInventory();
    expect(screen.getByText("Rosewood A")).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("creates a block through the drawer form", async () => {
    const props = renderInventory();
    fireEvent.click(screen.getByRole("button", { name: "New block" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Block name"), {
      target: { value: "Maple Annexe" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create block" }));
    await waitFor(() => {
      expect(props.onCreateBlock).toHaveBeenCalledWith({
        name: "Maple Annexe",
        description: "",
      });
    });
  });

  it("shows floors for the selected block and selects blocks", () => {
    const props = renderInventory({ selectedBlockId: "block-1" });
    expect(screen.getByText("First floor")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View floors" }));
    expect(props.onSelectBlock).toHaveBeenCalledWith("block-1");
  });

  it("validates floor numbers in the floor drawer", async () => {
    renderInventory({ selectedBlockId: "block-1" });
    fireEvent.click(screen.getByRole("button", { name: "New floor" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Floor number"), {
      target: { value: "101" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create floor" }));
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toContain("between -2 and 100");
    });
  });

  it("hides management controls for read-only roles", () => {
    renderInventory({ canManage: false });
    expect(screen.queryByRole("button", { name: "New block" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });
});

describe("InventoryAdmin rooms tab", () => {
  it("filters by category and AC type via container callbacks", () => {
    const props = renderInventory();
    fireEvent.click(screen.getByRole("button", { name: "Rooms & beds" }));
    expect(screen.getByText("101")).toBeTruthy();
    expect(screen.getByText("Double · AC")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by category"), {
      target: { value: "TRIPLE" },
    });
    expect(props.onFiltersChange).toHaveBeenCalledWith(
      expect.objectContaining({ category: "TRIPLE" }),
    );
    fireEvent.change(screen.getByLabelText("Filter by AC type"), {
      target: { value: "NON_AC" },
    });
    expect(props.onFiltersChange).toHaveBeenCalledWith(
      expect.objectContaining({ acType: "NON_AC" }),
    );
  });

  it("creates a room with derived category defaults from the drawer", async () => {
    const props = renderInventory();
    fireEvent.click(screen.getByRole("button", { name: "Rooms & beds" }));
    fireEvent.click(screen.getByRole("button", { name: "New room" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Room number"), {
      target: { value: "202" },
    });
    fireEvent.change(within(dialog).getByLabelText("Category"), {
      target: { value: "TRIPLE" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create room" }));
    await waitFor(() => {
      expect(props.onCreateRoom).toHaveBeenCalledWith(
        expect.objectContaining({ roomNumber: "202", category: "TRIPLE", floorId: "floor-1" }),
      );
    });
  });

  it("shows beds for the selected room with maintenance actions", () => {
    const props = renderInventory({ selectedRoom: ROOM, beds: BEDS });
    fireEvent.click(screen.getByRole("button", { name: "Rooms & beds" }));
    expect(screen.getByText(/Room 101 — beds \(2\/2\)/)).toBeTruthy();
    expect(screen.getByText("BED-001")).toBeTruthy();
    // Occupied bed's maintenance button is disabled; vacant bed's is not.
    const lockButtons = screen.getAllByRole("button", { name: "Maintenance lock" });
    expect((lockButtons[0] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(lockButtons[1] as HTMLElement);
    expect(props.onToggleMaintenance).toHaveBeenCalledWith(BEDS[1]);
    // At capacity: no add-bed form.
    expect(screen.getByText(/at capacity/)).toBeTruthy();
  });

  it("shows empty states for missing rooms", () => {
    renderInventory({ rooms: [] });
    fireEvent.click(screen.getByRole("button", { name: "Rooms & beds" }));
    expect(screen.getByText("No rooms match these filters.")).toBeTruthy();
  });
});
