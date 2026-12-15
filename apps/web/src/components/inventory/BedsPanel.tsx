"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { BedForm, type BedFormValues } from "./InventoryForms";
import type { BedStatus, BedView, RoomView } from "./inventory-types";

function bedStatusBadge(status: BedStatus) {
  if (status === "OCCUPIED") return <Badge tone="accent">Occupied</Badge>;
  if (status === "VACANT") return <Badge tone="success">Vacant</Badge>;
  if (status === "RESERVED") return <Badge tone="warning">Reserved</Badge>;
  return <Badge tone="danger">Maintenance</Badge>;
}

export interface BedsPanelProps {
  room: RoomView;
  beds: BedView[];
  isLoading?: boolean;
  canManage: boolean;
  onCreateBed: (values: BedFormValues) => void;
  onToggleMaintenance: (bed: BedView) => void;
}

/** Beds of the selected room: creation (up to capacity) and maintenance lock. */
export function BedsPanel({
  room,
  beds,
  isLoading = false,
  canManage,
  onCreateBed,
  onToggleMaintenance,
}: BedsPanelProps) {
  const atCapacity = beds.length >= room.capacity;
  const columns: DataTableColumn<BedView>[] = [
    {
      key: "bedNumber",
      header: "Bed",
      render: (bed) => (
        <span>
          <span className="block font-medium">{bed.bedNumber}</span>
          {bed.label ? <span className="block text-xs text-ink-muted">{bed.label}</span> : null}
        </span>
      ),
    },
    { key: "assetTag", header: "Asset tag", render: (bed) => bed.assetTag ?? "—" },
    { key: "status", header: "Status", render: (bed) => bedStatusBadge(bed.status) },
    {
      key: "actions",
      header: "Actions",
      render: (bed) =>
        canManage ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={bed.status === "OCCUPIED"}
            title={
              bed.status === "OCCUPIED" ? "Occupied beds cannot go under maintenance" : undefined
            }
            onClick={() => onToggleMaintenance(bed)}
          >
            {bed.status === "MAINTENANCE" ? "Release lock" : "Maintenance lock"}
          </Button>
        ) : null,
    },
  ];

  return (
    <section aria-label={`Beds in room ${room.roomNumber}`} className="mt-6">
      <h3 className="font-serif text-lg font-semibold">
        Room {room.roomNumber} — beds ({beds.length}/{room.capacity})
      </h3>
      {isLoading ? (
        <p role="status" className="py-6 text-sm text-ink-muted">
          Loading beds…
        </p>
      ) : (
        <DataTable
          caption={`Beds in room ${room.roomNumber}`}
          columns={columns}
          rows={beds.filter((bed) => bed.isActive)}
          rowKey={(bed) => bed.id}
          emptyMessage="No beds yet — add beds up to the room capacity."
        />
      )}
      {canManage && !atCapacity ? <BedForm onSubmit={onCreateBed} /> : null}
      {canManage && atCapacity ? (
        <p className="mt-3 text-sm text-ink-muted">
          This room is at capacity ({room.capacity} beds).
        </p>
      ) : null}
    </section>
  );
}
