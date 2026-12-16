"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { CATEGORY_LABELS, STATUS_LABELS, formatOverdue } from "./complaint-types";
import type { ComplaintView } from "./complaint-types";

export type DrawerMode = "assign" | "resolve";

export interface StatusUpdateDrawerProps {
  complaint: ComplaintView | null;
  mode: DrawerMode;
  technicians: { id: string; label: string }[];
  onClose: () => void;
  onAssign: (complaint: ComplaintView, technicianId: string) => void;
  onResolve: (complaint: ComplaintView, notes: string) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/** Drawer for the two text-entry transitions: assign a technician, or resolve with notes. */
export function StatusUpdateDrawer({
  complaint,
  mode,
  technicians,
  onClose,
  onAssign,
  onResolve,
}: StatusUpdateDrawerProps) {
  const [technicianId, setTechnicianId] = useState(technicians[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!complaint) return;
    if (mode === "assign") {
      if (!technicianId) {
        setError("Choose a technician first");
        return;
      }
      onAssign(complaint, technicianId);
    } else {
      if (notes.trim().length < 3) {
        setError("Resolution notes are required (at least 3 characters)");
        return;
      }
      onResolve(complaint, notes.trim());
    }
    setNotes("");
    setError(undefined);
    onClose();
  }

  return (
    <Drawer
      open={complaint !== null}
      onClose={onClose}
      title={mode === "assign" ? "Assign technician" : "Resolve ticket"}
      description={
        complaint
          ? `${complaint.title} · ${CATEGORY_LABELS[complaint.category]} · currently ${STATUS_LABELS[complaint.status]}`
          : undefined
      }
    >
      {complaint ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {complaint.isBreached &&
          complaint.status !== "RESOLVED" &&
          complaint.status !== "CLOSED" ? (
            <p
              role="alert"
              className="rounded-sm border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
            >
              SLA breached by {formatOverdue(complaint.overdueMinutes)} — escalation level{" "}
              {complaint.escalationLevel}.
            </p>
          ) : null}
          {mode === "assign" ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="drawer-tech" className="text-sm font-medium text-ink">
                Technician
              </label>
              <select
                id="drawer-tech"
                className={selectClass}
                value={technicianId}
                onChange={(e) => setTechnicianId(e.target.value)}
              >
                {technicians.length === 0 ? (
                  <option value="">No technicians available</option>
                ) : null}
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="drawer-notes" className="text-sm font-medium text-ink">
                Resolution notes
              </label>
              <textarea
                id="drawer-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What was fixed, parts replaced…"
                rows={4}
                className="rounded-sm border border-hairline bg-surface px-3 py-2 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
              />
            </div>
          )}
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">
              {mode === "assign" ? "Assign technician" : "Mark resolved"}
            </Button>
          </div>
        </form>
      ) : null}
    </Drawer>
  );
}
