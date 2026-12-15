"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  BED_CELL_CLASSES,
  BED_STATUS_LABELS,
  HEAT_CLASSES,
  HEAT_LABELS,
  formatRate,
  heatLevel,
} from "./occupancy-heat";
import type { BedCell, BedStatus, OccupancyHeatmapData, RoomCell } from "./occupancy-types";

export interface OccupancyHeatmapProps {
  heatmap: OccupancyHeatmapData | null;
  isLoading?: boolean;
  isRefreshing?: boolean;
  onRefresh: () => void;
}

interface SelectedBed {
  room: RoomCell;
  bed: BedCell;
  blockName: string;
  floorNumber: number;
}

function StatCard({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-md border border-hairline bg-surface px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className={`mt-1 font-serif text-2xl font-semibold tabular-nums ${tone ?? "text-ink"}`}>
        {value}
      </p>
    </div>
  );
}

function BedGrid({
  room,
  blockName,
  floorNumber,
  selectedBedId,
  onSelectBed,
}: {
  room: RoomCell;
  blockName: string;
  floorNumber: number;
  selectedBedId: string | null;
  onSelectBed: (selection: SelectedBed) => void;
}) {
  const level = heatLevel(room.counts.occupancyRate);
  return (
    <div className="rounded-md border border-hairline bg-surface p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-medium">
          Room {room.roomNumber}{" "}
          <span className="text-xs font-normal text-ink-muted">
            {room.category.toLowerCase()} · {room.acType === "AC" ? "AC" : "Non-AC"}
          </span>
        </p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${HEAT_CLASSES[level]}`}
          title={HEAT_LABELS[level]}
        >
          {formatRate(room.counts.occupancyRate)}
        </span>
      </div>
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label={`Beds in room ${room.roomNumber}`}
      >
        {room.beds.map((bed) => (
          <button
            key={bed.bedId}
            type="button"
            aria-label={`Room ${room.roomNumber} bed ${bed.bedNumber} ${BED_STATUS_LABELS[bed.status].toLowerCase()}`}
            aria-pressed={selectedBedId === bed.bedId}
            onClick={() => onSelectBed({ room, bed, blockName, floorNumber })}
            className={`h-9 min-w-11 rounded-sm border px-2 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-accent ${BED_CELL_CLASSES[bed.status]} ${
              selectedBedId === bed.bedId ? "ring-2 ring-ink ring-offset-1" : ""
            }`}
          >
            {bed.bedNumber}
          </button>
        ))}
        {room.beds.length === 0 ? (
          <span className="text-xs text-ink-muted">No beds recorded</span>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Interactive occupancy heatmap: block/floor sections with per-room heat,
 * clickable bed cells (occupied/vacant/reserved/maintenance), and a totals
 * strip. All data comes from the cached `/occupancy/heatmap` API.
 */
export function OccupancyHeatmap({
  heatmap,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
}: OccupancyHeatmapProps) {
  const [blockFilter, setBlockFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<BedStatus | "">("");
  const [selected, setSelected] = useState<SelectedBed | null>(null);

  if (isLoading) {
    return (
      <p role="status" className="py-16 text-center text-sm text-ink-muted">
        Loading occupancy…
      </p>
    );
  }

  if (!heatmap || heatmap.blocks.length === 0) {
    return (
      <section>
        <h2 className="font-serif text-2xl font-semibold">Occupancy heatmap</h2>
        <p className="py-10 text-center text-sm text-ink-muted">
          No active blocks yet — occupancy will appear once inventory is created.
        </p>
      </section>
    );
  }

  const totals = heatmap.totals;
  const visibleBlocks = blockFilter
    ? heatmap.blocks.filter((block) => block.blockId === blockFilter)
    : heatmap.blocks;

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Occupancy heatmap</h2>
          <p className="text-sm text-ink-muted">
            Live bed states across every block. Updated{" "}
            {new Date(heatmap.generatedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
            .
          </p>
        </div>
        <Button variant="secondary" size="sm" loading={isRefreshing} onClick={onRefresh}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Occupancy totals">
        <StatCard
          label="Occupancy"
          value={formatRate(totals.occupancyRate)}
          tone="text-accent-strong"
        />
        <StatCard label="Occupied" value={String(totals.occupied)} />
        <StatCard label="Vacant" value={String(totals.vacant)} tone="text-success" />
        <StatCard label="Reserved" value={String(totals.reserved)} tone="text-warning" />
        <StatCard label="Maintenance" value={String(totals.maintenance)} tone="text-danger" />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Block
          <select
            aria-label="Filter by block"
            className="h-10 rounded-sm border border-hairline bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent"
            value={blockFilter}
            onChange={(e) => setBlockFilter(e.target.value)}
          >
            <option value="">All blocks</option>
            {heatmap.blocks.map((block) => (
              <option key={block.blockId} value={block.blockId}>
                {block.blockName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Highlight beds
          <select
            aria-label="Highlight bed status"
            className="h-10 rounded-sm border border-hairline bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as BedStatus | "")}
          >
            <option value="">All beds</option>
            <option value="VACANT">Vacant</option>
            <option value="OCCUPIED">Occupied</option>
            <option value="RESERVED">Reserved</option>
            <option value="MAINTENANCE">Maintenance</option>
          </select>
        </label>
        <ul className="ml-auto flex flex-wrap gap-2 text-xs text-ink-muted" aria-label="Legend">
          {(Object.keys(BED_STATUS_LABELS) as BedStatus[]).map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-sm border ${BED_CELL_CLASSES[status]}`}
              />
              {BED_STATUS_LABELS[status]}
            </li>
          ))}
        </ul>
      </div>

      {selected ? (
        <p
          role="status"
          className="mt-4 rounded-md border border-hairline bg-surface-secondary px-4 py-3 text-sm"
        >
          <span className="font-medium">
            {selected.blockName} · Floor {selected.floorNumber} · Room {selected.room.roomNumber} ·
            Bed {selected.bed.bedNumber}
          </span>{" "}
          —{" "}
          <Badge
            tone={
              selected.bed.status === "VACANT"
                ? "success"
                : selected.bed.status === "OCCUPIED"
                  ? "accent"
                  : selected.bed.status === "RESERVED"
                    ? "warning"
                    : "danger"
            }
          >
            {BED_STATUS_LABELS[selected.bed.status]}
          </Badge>
          {selected.bed.studentId ? <> · Student {selected.bed.studentId}</> : null}
          {selected.bed.assetTag ? <> · Asset {selected.bed.assetTag}</> : null}
        </p>
      ) : null}

      {visibleBlocks.map((block) => (
        <div key={block.blockId} className="mt-8">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h3 className="font-serif text-xl font-semibold">{block.blockName}</h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${HEAT_CLASSES[heatLevel(block.counts.occupancyRate)]}`}
            >
              {HEAT_LABELS[heatLevel(block.counts.occupancyRate)]} ·{" "}
              {formatRate(block.counts.occupancyRate)}
            </span>
            <span className="text-sm text-ink-muted">
              {block.counts.occupied}/{block.counts.totalBeds} beds occupied
            </span>
          </div>
          {block.floors.map((floor) => (
            <div key={floor.floorId} className="mb-5">
              <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">
                {floor.name ?? `Floor ${floor.floorNumber}`} · {floor.counts.occupied}/
                {floor.counts.totalBeds} occupied
              </h4>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {floor.rooms
                  .filter(
                    (room) => !statusFilter || room.beds.some((bed) => bed.status === statusFilter),
                  )
                  .map((room) => (
                    <BedGrid
                      key={room.roomId}
                      room={room}
                      blockName={block.blockName}
                      floorNumber={floor.floorNumber}
                      selectedBedId={selected?.bed.bedId ?? null}
                      onSelectBed={setSelected}
                    />
                  ))}
              </div>
              {statusFilter &&
              floor.rooms.filter((room) => room.beds.some((bed) => bed.status === statusFilter))
                .length === 0 ? (
                <p className="text-sm text-ink-muted">
                  No {BED_STATUS_LABELS[statusFilter].toLowerCase()} beds on this floor.
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
