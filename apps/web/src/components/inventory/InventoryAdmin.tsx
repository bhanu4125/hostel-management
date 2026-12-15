"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { BedsPanel } from "./BedsPanel";
import { BlockForm, FloorForm, RoomForm } from "./InventoryForms";
import type {
  BedFormValues,
  BlockFormValues,
  FloorFormValues,
  RoomFormValues,
} from "./InventoryForms";
import type {
  AcType,
  BedView,
  BlockView,
  FloorView,
  RoomCategory,
  RoomView,
} from "./inventory-types";
import { CATEGORY_LABELS, formatOccupancyRate } from "./inventory-types";

export interface RoomFilters {
  category: RoomCategory | "";
  acType: AcType | "";
  search: string;
}

type DrawerState =
  | { kind: "block"; block?: BlockView }
  | { kind: "floor"; floor?: FloorView }
  | { kind: "room"; room?: RoomView }
  | null;

export interface InventoryAdminProps {
  blocks: BlockView[];
  floors: FloorView[];
  floorOptions: { id: string; label: string }[];
  rooms: RoomView[];
  selectedBlockId: string;
  selectedRoom: RoomView | null;
  beds: BedView[];
  filters: RoomFilters;
  canManage: boolean;
  isLoading?: boolean;
  bedsLoading?: boolean;
  onSelectBlock: (blockId: string) => void;
  onSelectRoom: (room: RoomView) => void;
  onFiltersChange: (filters: RoomFilters) => void;
  onCreateBlock: (values: BlockFormValues) => void;
  onUpdateBlock: (block: BlockView, values: BlockFormValues) => void;
  onDeactivateBlock: (block: BlockView) => void;
  onCreateFloor: (blockId: string, values: FloorFormValues) => void;
  onUpdateFloor: (floor: FloorView, values: FloorFormValues) => void;
  onDeactivateFloor: (floor: FloorView) => void;
  onCreateRoom: (values: RoomFormValues) => void;
  onUpdateRoom: (room: RoomView, values: RoomFormValues) => void;
  onDeactivateRoom: (room: RoomView) => void;
  onCreateBed: (roomId: string, values: BedFormValues) => void;
  onToggleMaintenance: (bed: BedView) => void;
}

const selectClass =
  "h-10 rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/**
 * Blocks, floors and rooms management: capacity-aware tables, room filters,
 * and create/edit drawers. Data fetching lives in the page container; this
 * view is fully prop-driven (and therefore unit-testable).
 */
export function InventoryAdmin(props: InventoryAdminProps) {
  const [tab, setTab] = useState<"blocks" | "rooms">("blocks");
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const {
    blocks,
    floors,
    selectedBlockId,
    selectedRoom,
    rooms,
    beds,
    canManage,
    isLoading = false,
  } = props;

  const closeDrawer = () => setDrawer(null);

  const blockColumns: DataTableColumn<BlockView>[] = [
    {
      key: "name",
      header: "Block",
      sortable: true,
      render: (block) => (
        <span>
          <span className="block font-medium">{block.name}</span>
          {block.description ? (
            <span className="block text-xs text-ink-muted">{block.description}</span>
          ) : null}
        </span>
      ),
    },
    { key: "floorCount", header: "Floors", sortable: true, numeric: true },
    { key: "roomCount", header: "Rooms", sortable: true, numeric: true },
    { key: "bedCount", header: "Beds", sortable: true, numeric: true },
    {
      key: "occupancyRate",
      header: "Occupancy",
      sortable: true,
      numeric: true,
      render: (block) => formatOccupancyRate(block.occupancyRate),
    },
    {
      key: "isActive",
      header: "Status",
      render: (block) =>
        block.isActive ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <Badge tone="danger">Inactive</Badge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (block) => (
        <span className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => props.onSelectBlock(block.id)}>
            View floors
          </Button>
          {canManage ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDrawer({ kind: "block", block })}
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={!block.isActive}
                onClick={() => props.onDeactivateBlock(block)}
              >
                Deactivate
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  const floorColumns: DataTableColumn<FloorView>[] = [
    {
      key: "floorNumber",
      header: "Floor",
      sortable: true,
      numeric: true,
      render: (floor) => floor.name ?? `Floor ${floor.floorNumber}`,
    },
    { key: "roomCount", header: "Rooms", numeric: true },
    { key: "bedCount", header: "Beds", numeric: true },
    {
      key: "occupancyRate",
      header: "Occupancy",
      numeric: true,
      render: (floor) => formatOccupancyRate(floor.occupancyRate),
    },
    {
      key: "actions",
      header: "Actions",
      render: (floor) =>
        canManage ? (
          <span className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDrawer({ kind: "floor", floor })}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!floor.isActive}
              onClick={() => props.onDeactivateFloor(floor)}
            >
              Deactivate
            </Button>
          </span>
        ) : null,
    },
  ];

  const roomColumns: DataTableColumn<RoomView>[] = [
    {
      key: "roomNumber",
      header: "Room",
      sortable: true,
      render: (room) => <span className="font-medium">{room.roomNumber}</span>,
    },
    {
      key: "category",
      header: "Category",
      render: (room) =>
        `${CATEGORY_LABELS[room.category]} · ${room.acType === "AC" ? "AC" : "Non-AC"}`,
    },
    {
      key: "bedCounts",
      header: "Beds (occupied/vacant)",
      numeric: true,
      render: (room) => `${room.bedCounts.occupied}/${room.bedCounts.vacant} of ${room.capacity}`,
    },
    {
      key: "isActive",
      header: "Status",
      render: (room) =>
        room.isActive ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <Badge tone="danger">Inactive</Badge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (room) => (
        <span className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => props.onSelectRoom(room)}>
            Beds
          </Button>
          {canManage ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDrawer({ kind: "room", room })}
              >
                Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={!room.isActive}
                onClick={() => props.onDeactivateRoom(room)}
              >
                Deactivate
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Hostel inventory</h2>
          <p className="text-sm text-ink-muted">
            Blocks, floors, rooms and beds — capacity and occupancy at a glance.
          </p>
        </div>
        <div className="flex gap-2" role="tablist" aria-label="Inventory views">
          <Button
            variant={tab === "blocks" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("blocks")}
          >
            Blocks &amp; floors
          </Button>
          <Button
            variant={tab === "rooms" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("rooms")}
          >
            Rooms &amp; beds
          </Button>
        </div>
      </div>

      {tab === "blocks" ? (
        <>
          <div className="mb-3 flex justify-end">
            {canManage ? (
              <Button size="sm" onClick={() => setDrawer({ kind: "block" })}>
                New block
              </Button>
            ) : null}
          </div>
          {isLoading ? (
            <p role="status" className="py-10 text-center text-sm text-ink-muted">
              Loading blocks…
            </p>
          ) : (
            <DataTable
              caption="Hostel blocks"
              columns={blockColumns}
              rows={blocks}
              rowKey={(b) => b.id}
              emptyMessage="No blocks yet — create the first block to start building inventory."
            />
          )}

          {selectedBlockId ? (
            <div className="mt-8">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-serif text-lg font-semibold">Floors</h3>
                {canManage ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDrawer({ kind: "floor" })}
                  >
                    New floor
                  </Button>
                ) : null}
              </div>
              <DataTable
                caption="Floors of selected block"
                columns={floorColumns}
                rows={floors}
                rowKey={(f) => f.id}
                emptyMessage="No floors in this block yet."
              />
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Search rooms
              <input
                type="search"
                value={props.filters.search}
                onChange={(e) =>
                  props.onFiltersChange({ ...props.filters, search: e.target.value })
                }
                placeholder="Room number…"
                className="h-10 w-52 rounded-sm border border-hairline bg-surface px-3 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Category
              <select
                aria-label="Filter by category"
                className={selectClass}
                value={props.filters.category}
                onChange={(e) =>
                  props.onFiltersChange({
                    ...props.filters,
                    category: e.target.value as RoomCategory | "",
                  })
                }
              >
                <option value="">All categories</option>
                <option value="SINGLE">Single</option>
                <option value="DOUBLE">Double</option>
                <option value="TRIPLE">Triple</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              AC type
              <select
                aria-label="Filter by AC type"
                className={selectClass}
                value={props.filters.acType}
                onChange={(e) =>
                  props.onFiltersChange({ ...props.filters, acType: e.target.value as AcType | "" })
                }
              >
                <option value="">All rooms</option>
                <option value="AC">AC</option>
                <option value="NON_AC">Non-AC</option>
              </select>
            </label>
            {canManage ? (
              <Button size="sm" onClick={() => setDrawer({ kind: "room" })}>
                New room
              </Button>
            ) : null}
          </div>
          {isLoading ? (
            <p role="status" className="py-10 text-center text-sm text-ink-muted">
              Loading rooms…
            </p>
          ) : (
            <DataTable
              caption="Hostel rooms"
              columns={roomColumns}
              rows={rooms}
              rowKey={(r) => r.id}
              emptyMessage="No rooms match these filters."
            />
          )}
          {selectedRoom ? (
            <BedsPanel
              room={selectedRoom}
              beds={beds}
              isLoading={props.bedsLoading ?? false}
              canManage={canManage}
              onCreateBed={(values: BedFormValues) => props.onCreateBed(selectedRoom.id, values)}
              onToggleMaintenance={props.onToggleMaintenance}
            />
          ) : null}
        </>
      )}

      <Drawer
        open={drawer !== null}
        onClose={closeDrawer}
        title={
          drawer?.kind === "block"
            ? drawer.block
              ? "Edit block"
              : "New block"
            : drawer?.kind === "floor"
              ? drawer.floor
                ? "Edit floor"
                : "New floor"
              : drawer?.kind === "room"
                ? drawer.room
                  ? "Edit room"
                  : "New room"
                : ""
        }
      >
        {drawer?.kind === "block" ? (
          <BlockForm
            key={drawer.block?.id ?? "new-block"}
            initial={drawer.block}
            submitLabel={drawer.block ? "Save changes" : "Create block"}
            onSubmit={(values) => {
              if (drawer.block) props.onUpdateBlock(drawer.block, values);
              else props.onCreateBlock(values);
              closeDrawer();
            }}
          />
        ) : null}
        {drawer?.kind === "floor" ? (
          <FloorForm
            key={drawer.floor?.id ?? "new-floor"}
            initial={drawer.floor}
            submitLabel={drawer.floor ? "Save changes" : "Create floor"}
            onSubmit={(values) => {
              if (drawer.floor) props.onUpdateFloor(drawer.floor, values);
              else props.onCreateFloor(selectedBlockId, values);
              closeDrawer();
            }}
          />
        ) : null}
        {drawer?.kind === "room" ? (
          <RoomForm
            key={drawer.room?.id ?? "new-room"}
            floors={props.floorOptions}
            initial={drawer.room}
            submitLabel={drawer.room ? "Save changes" : "Create room"}
            onSubmit={(values) => {
              if (drawer.room) props.onUpdateRoom(drawer.room, values);
              else props.onCreateRoom(values);
              closeDrawer();
            }}
          />
        ) : null}
      </Drawer>
    </section>
  );
}
