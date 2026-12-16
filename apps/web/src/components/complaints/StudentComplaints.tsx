"use client";

import { ComplaintTracker } from "./ComplaintTracker";
import { TicketForm, type TicketFormValues } from "./TicketForm";
import type { ComplaintView } from "./complaint-types";

export interface StudentComplaintsProps {
  complaints: ComplaintView[];
  rooms: { id: string; label: string }[];
  onCreate: (values: TicketFormValues) => void;
  onClose: (complaint: ComplaintView) => void;
}

/** Student maintenance home: raise a ticket, then track it live. */
export function StudentComplaints({
  complaints,
  rooms,
  onCreate,
  onClose,
}: StudentComplaintsProps) {
  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Maintenance complaints</h2>
        <p className="text-sm text-ink-muted">
          Report electrical, plumbing, Wi-Fi, furniture or housekeeping issues and track them to
          resolution.
        </p>
      </div>
      <TicketForm rooms={rooms} onSubmit={onCreate} />
      <ComplaintTracker complaints={complaints} onClose={onClose} />
    </section>
  );
}
