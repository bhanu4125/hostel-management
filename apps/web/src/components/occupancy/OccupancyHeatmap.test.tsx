import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OccupancyHeatmap } from "./OccupancyHeatmap";
import { heatLevel } from "./occupancy-heat";
import type { OccupancyHeatmapData } from "./occupancy-types";

const HEATMAP: OccupancyHeatmapData = {
  generatedAt: "2026-12-15T10:00:00.000Z",
  totals: {
    totalBeds: 6,
    occupied: 3,
    vacant: 1,
    reserved: 1,
    maintenance: 1,
    occupancyRate: 0.5,
  },
  byCategory: {
    SINGLE: { totalBeds: 1, occupied: 0, vacant: 0, reserved: 0, maintenance: 1, occupancyRate: 0 },
    DOUBLE: {
      totalBeds: 2,
      occupied: 1,
      vacant: 1,
      reserved: 0,
      maintenance: 0,
      occupancyRate: 0.5,
    },
    TRIPLE: {
      totalBeds: 3,
      occupied: 2,
      vacant: 0,
      reserved: 1,
      maintenance: 0,
      occupancyRate: 0.667,
    },
  },
  blocks: [
    {
      blockId: "block-1",
      blockName: "Rosewood A",
      counts: {
        totalBeds: 3,
        occupied: 1,
        vacant: 1,
        reserved: 0,
        maintenance: 1,
        occupancyRate: 0.333,
      },
      floors: [
        {
          floorId: "floor-1",
          floorNumber: 1,
          name: "First floor",
          counts: {
            totalBeds: 3,
            occupied: 1,
            vacant: 1,
            reserved: 0,
            maintenance: 1,
            occupancyRate: 0.333,
          },
          rooms: [
            {
              roomId: "room-1",
              roomNumber: "101",
              category: "DOUBLE",
              acType: "NON_AC",
              capacity: 2,
              counts: {
                totalBeds: 2,
                occupied: 1,
                vacant: 1,
                reserved: 0,
                maintenance: 0,
                occupancyRate: 0.5,
              },
              beds: [
                {
                  bedId: "bed-1",
                  bedNumber: "B1",
                  label: null,
                  assetTag: "BED-001",
                  status: "OCCUPIED",
                  studentId: "student-1",
                },
                {
                  bedId: "bed-2",
                  bedNumber: "B2",
                  label: null,
                  assetTag: "BED-002",
                  status: "VACANT",
                  studentId: null,
                },
              ],
            },
            {
              roomId: "room-2",
              roomNumber: "102",
              category: "SINGLE",
              acType: "AC",
              capacity: 1,
              counts: {
                totalBeds: 1,
                occupied: 0,
                vacant: 0,
                reserved: 0,
                maintenance: 1,
                occupancyRate: 0,
              },
              beds: [
                {
                  bedId: "bed-3",
                  bedNumber: "B1",
                  label: null,
                  assetTag: null,
                  status: "MAINTENANCE",
                  studentId: null,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      blockId: "block-2",
      blockName: "Maple Annexe",
      counts: {
        totalBeds: 3,
        occupied: 2,
        vacant: 0,
        reserved: 1,
        maintenance: 0,
        occupancyRate: 0.667,
      },
      floors: [
        {
          floorId: "floor-2",
          floorNumber: 0,
          name: null,
          counts: {
            totalBeds: 3,
            occupied: 2,
            vacant: 0,
            reserved: 1,
            maintenance: 0,
            occupancyRate: 0.667,
          },
          rooms: [
            {
              roomId: "room-3",
              roomNumber: "G1",
              category: "TRIPLE",
              acType: "NON_AC",
              capacity: 3,
              counts: {
                totalBeds: 3,
                occupied: 2,
                vacant: 0,
                reserved: 1,
                maintenance: 0,
                occupancyRate: 0.667,
              },
              beds: [
                {
                  bedId: "bed-4",
                  bedNumber: "B1",
                  label: null,
                  assetTag: null,
                  status: "OCCUPIED",
                  studentId: "student-2",
                },
                {
                  bedId: "bed-5",
                  bedNumber: "B2",
                  label: null,
                  assetTag: null,
                  status: "OCCUPIED",
                  studentId: "student-3",
                },
                {
                  bedId: "bed-6",
                  bedNumber: "B3",
                  label: null,
                  assetTag: null,
                  status: "RESERVED",
                  studentId: null,
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

function renderHeatmap(overrides: Partial<Parameters<typeof OccupancyHeatmap>[0]> = {}) {
  const props = {
    heatmap: HEATMAP,
    onRefresh: vi.fn(),
    ...overrides,
  };
  render(<OccupancyHeatmap {...props} />);
  return props;
}

describe("heatLevel", () => {
  it("buckets occupancy rates into editorial heat levels", () => {
    expect(heatLevel(0)).toBe("empty");
    expect(heatLevel(0.25)).toBe("low");
    expect(heatLevel(0.5)).toBe("moderate");
    expect(heatLevel(0.8)).toBe("high");
    expect(heatLevel(1)).toBe("full");
  });
});

describe("OccupancyHeatmap", () => {
  it("renders totals, legend and bed cells with accessible status labels", () => {
    renderHeatmap();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Room 101 bed B1 occupied")).toBeTruthy();
    expect(screen.getByLabelText("Room 101 bed B2 vacant")).toBeTruthy();
    expect(screen.getByLabelText("Room 102 bed B1 maintenance")).toBeTruthy();
    expect(screen.getByLabelText("Room G1 bed B3 reserved")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Rosewood A" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Maple Annexe" })).toBeTruthy();
  });

  it("shows bed details when a cell is selected", () => {
    renderHeatmap();
    fireEvent.click(screen.getByLabelText("Room 101 bed B1 occupied"));
    expect(screen.getByRole("status").textContent).toContain("Room 101");
    expect(screen.getByRole("status").textContent).toContain("student-1");
    expect(screen.getByRole("status").textContent).toContain("BED-001");
  });

  it("filters blocks and highlights a bed status", () => {
    renderHeatmap();
    fireEvent.change(screen.getByLabelText("Filter by block"), {
      target: { value: "block-2" },
    });
    expect(screen.queryByRole("heading", { name: "Rosewood A" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Maple Annexe" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Highlight bed status"), {
      target: { value: "MAINTENANCE" },
    });
    expect(screen.getByText(/No maintenance beds on this floor/)).toBeTruthy();
  });

  it("calls the refresh handler", () => {
    const props = renderHeatmap();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(props.onRefresh).toHaveBeenCalledOnce();
  });

  it("shows loading and empty states", () => {
    const { unmount } = render(<OccupancyHeatmap heatmap={null} isLoading onRefresh={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toContain("Loading occupancy");
    unmount();
    render(<OccupancyHeatmap heatmap={{ ...HEATMAP, blocks: [] }} onRefresh={vi.fn()} />);
    expect(screen.getByText(/No active blocks yet/)).toBeTruthy();
  });
});
