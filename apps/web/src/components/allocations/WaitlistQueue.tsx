"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import type { AcType, RoomCategory } from "@/components/inventory/inventory-types";
import { CATEGORY_LABELS } from "@/components/inventory/inventory-types";
import type { WaitlistEntryView } from "./allocation-types";

export interface WaitlistQueueProps {
  entries: WaitlistEntryView[];
  currentUserId: string;
  canManage: boolean;
  onJoin: (values: { category: RoomCategory; acType: AcType | null }) => void;
  onCancel: (entry: WaitlistEntryView) => void;
}

const selectClass =
  "h-10 rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/**
 * FIFO waitlist queue by room category plus the join form. Promotion is
 * automatic server-side when a bed is vacated; students here only watch
 * their position or cancel.
 */
export function WaitlistQueue({
  entries,
  currentUserId,
  canManage,
  onJoin,
  onCancel,
}: WaitlistQueueProps) {
  const [category, setCategory] = useState<RoomCategory>("SINGLE");
  const [acPreference, setAcPreference] = useState<"ANY" | AcType>("ANY");

  function handleJoin(event: FormEvent): void {
    event.preventDefault();
    onJoin({ category, acType: acPreference === "ANY" ? null : acPreference });
  }

  const columns: DataTableColumn<WaitlistEntryView>[] = [
    {
      key: "position",
      header: "Position",
      numeric: true,
      render: (entry) => (entry.position === null ? "—" : `#${entry.position}`),
    },
    {
      key: "studentLabel",
      header: "Student",
      render: (entry) => entry.studentLabel ?? entry.studentId,
    },
    {
      key: "category",
      header: "Wants",
      render: (entry) =>
        `${CATEGORY_LABELS[entry.category]} · ${entry.acType === null ? "Any AC" : entry.acType === "AC" ? "AC" : "Non-AC"}`,
    },
    {
      key: "status",
      header: "Status",
      render: (entry) =>
        entry.status === "WAITING" ? (
          <Badge tone="warning">Waiting</Badge>
        ) : entry.status === "PROMOTED" ? (
          <Badge tone="success">Promoted</Badge>
        ) : (
          <Badge tone="danger">Cancelled</Badge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (entry) =>
        entry.status === "WAITING" && (canManage || entry.studentId === currentUserId) ? (
          <Button variant="ghost" size="sm" onClick={() => onCancel(entry)}>
            Cancel
          </Button>
        ) : null,
    },
  ];

  return (
    <section aria-label="Waitlist queue" className="mt-10">
      <h3 className="font-serif text-xl font-semibold">Waitlist queue</h3>
      <p className="mb-3 text-sm text-ink-muted">
        When a bed is vacated, the next eligible student in each category is promoted automatically.
      </p>
      <DataTable
        caption="Waitlist queue"
        columns={columns}
        rows={entries}
        rowKey={(entry) => entry.id}
        emptyMessage="The waitlist is empty — every queued student has been housed."
      />
      <form onSubmit={handleJoin} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Room category
          <select
            aria-label="Waitlist category"
            className={selectClass}
            value={category}
            onChange={(e) => setCategory(e.target.value as RoomCategory)}
          >
            {(Object.keys(CATEGORY_LABELS) as RoomCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          AC preference
          <select
            aria-label="Waitlist AC preference"
            className={selectClass}
            value={acPreference}
            onChange={(e) => setAcPreference(e.target.value as "ANY" | AcType)}
          >
            <option value="ANY">Any</option>
            <option value="AC">AC only</option>
            <option value="NON_AC">Non-AC only</option>
          </select>
        </label>
        <Button type="submit" variant="secondary">
          Join waitlist
        </Button>
      </form>
    </section>
  );
}
