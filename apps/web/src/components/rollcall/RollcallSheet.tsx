"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { STATUS_LABELS } from "./rollcall-types";
import type {
  AttendanceRecordView,
  AttendanceStatus,
  ResidentRow,
  RollcallSummaryView,
} from "./rollcall-types";

export interface RollcallSheetProps {
  floors: { id: string; label: string }[];
  floorId: string;
  date: string;
  residents: ResidentRow[];
  records: AttendanceRecordView[];
  summary: RollcallSummaryView | null;
  isLoading?: boolean;
  onFloorChange: (floorId: string) => void;
  onDateChange: (date: string) => void;
  onSave: (entries: { studentId: string; status: AttendanceStatus }[]) => void;
}

const selectClass =
  "h-10 rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/**
 * Night roll-call sheet: pick a floor and date, mark each resident
 * present/on-leave/absent (unmarked rows are not submitted), then save —
 * the summary strip updates from the server computation.
 */
export function RollcallSheet({
  floors,
  floorId,
  date,
  residents,
  records,
  summary,
  isLoading = false,
  onFloorChange,
  onDateChange,
  onSave,
}: RollcallSheetProps) {
  const initial = () => {
    const map = new Map<string, AttendanceStatus>();
    for (const r of records) map.set(r.studentId, r.status);
    return map;
  };
  const [marks, setMarks] = useState<Map<string, AttendanceStatus>>(initial);

  function setStatus(studentId: string, value: string): void {
    setMarks((current) => {
      const next = new Map(current);
      if (!value) next.delete(studentId);
      else next.set(studentId, value as AttendanceStatus);
      return next;
    });
  }

  function handleSave(): void {
    const entries = residents
      .filter((r) => marks.has(r.studentId))
      .map((r) => ({ studentId: r.studentId, status: marks.get(r.studentId) as AttendanceStatus }));
    onSave(entries);
  }

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Night roll-call</h2>
        <p className="text-sm text-ink-muted">
          Mark every resident on the floor — unmarked students stay unmarked in the summary, never
          silently present.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rollcall-floor" className="text-sm font-medium text-ink">
            Floor
          </label>
          <select
            id="rollcall-floor"
            className={selectClass}
            value={floorId}
            onChange={(e) => onFloorChange(e.target.value)}
          >
            {floors.length === 0 ? <option value="">No floors</option> : null}
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <Input
          label="Date"
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
        />
        {summary ? (
          <div className="flex gap-2 pb-1" aria-label="Roll-call totals">
            <Badge tone="success">Present {summary.totals.present}</Badge>
            <Badge tone="warning">On leave {summary.totals.onLeave}</Badge>
            <Badge tone="danger">Absent {summary.totals.absent}</Badge>
            <Badge tone="neutral">Unmarked {summary.totals.unmarked}</Badge>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading residents…
        </p>
      ) : residents.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-muted">
          No active residents on this floor.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-hairline rounded-md border border-hairline bg-surface">
            {residents.map((resident) => (
              <li
                key={resident.studentId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <span>
                  <span className="block font-medium">{resident.label}</span>
                  <span className="block text-xs text-ink-muted">{resident.roomLabel}</span>
                </span>
                <label className="flex items-center gap-2 text-sm">
                  <span className="sr-only">Attendance for {resident.label}</span>
                  <select
                    aria-label={`Attendance for ${resident.label}`}
                    className={selectClass}
                    value={marks.get(resident.studentId) ?? ""}
                    onChange={(e) => setStatus(resident.studentId, e.target.value)}
                  >
                    <option value="">Unmarked</option>
                    {(Object.keys(STATUS_LABELS) as AttendanceStatus[]).map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center gap-3">
            <Button onClick={handleSave} disabled={marks.size === 0}>
              Save roll-call
            </Button>
            <span className="text-sm text-ink-muted">{marks.size} marked</span>
          </div>
        </>
      )}
    </section>
  );
}
