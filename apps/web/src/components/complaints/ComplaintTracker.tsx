"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { CATEGORY_LABELS, STATUS_LABELS, STATUS_ORDER, slaCountdownLabel } from "./complaint-types";
import type { ComplaintStatus, ComplaintView } from "./complaint-types";

export interface ComplaintTrackerProps {
  complaints: ComplaintView[];
  now?: Date;
  onClose: (complaint: ComplaintView) => void;
}

function statusBadge(status: ComplaintStatus) {
  if (status === "OPEN") return <Badge tone="warning">Open</Badge>;
  if (status === "ASSIGNED") return <Badge tone="accent">Assigned</Badge>;
  if (status === "IN_PROGRESS") return <Badge tone="accent">In progress</Badge>;
  if (status === "RESOLVED") return <Badge tone="success">Resolved</Badge>;
  return <Badge tone="neutral">Closed</Badge>;
}

function priorityBadge(priority: ComplaintView["priority"]) {
  if (priority === "URGENT") return <Badge tone="danger">Urgent</Badge>;
  if (priority === "HIGH") return <Badge tone="warning">High</Badge>;
  if (priority === "MEDIUM") return <Badge tone="neutral">Medium</Badge>;
  return <Badge tone="neutral">Low</Badge>;
}

function SlaBadge({ complaint, now }: { complaint: ComplaintView; now: Date }) {
  const open = complaint.status !== "RESOLVED" && complaint.status !== "CLOSED";
  if (open && complaint.isBreached) {
    return <Badge tone="danger">{slaCountdownLabel(complaint, now)}</Badge>;
  }
  return <span className="text-sm text-ink-muted">{slaCountdownLabel(complaint, now)}</span>;
}

/** Live ticket tracker: status timeline, SLA badge, resolution notes, close action. */
export function ComplaintTracker({ complaints, now = new Date(), onClose }: ComplaintTrackerProps) {
  const [selectedId, setSelectedId] = useState<string>("");
  const selected = complaints.find((c) => c.id === selectedId) ?? null;
  const selectedIndex = selected ? STATUS_ORDER.indexOf(selected.status) : -1;

  const columns: DataTableColumn<ComplaintView>[] = [
    {
      key: "title",
      header: "Ticket",
      render: (c) => (
        <span>
          <span className="block font-medium">{c.title}</span>
          <span className="block text-xs text-ink-muted">
            {CATEGORY_LABELS[c.category]}
            {c.roomLabel ? ` · ${c.roomLabel}` : ""}
          </span>
        </span>
      ),
    },
    { key: "priority", header: "Priority", render: (c) => priorityBadge(c.priority) },
    { key: "status", header: "Status", render: (c) => statusBadge(c.status) },
    { key: "sla", header: "SLA", render: (c) => <SlaBadge complaint={c} now={now} /> },
    {
      key: "actions",
      header: "Actions",
      render: (c) => (
        <span className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setSelectedId(c.id)}>
            Track
          </Button>
          {c.status === "RESOLVED" ? (
            <Button variant="secondary" size="sm" onClick={() => onClose(c)}>
              Close ticket
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <section aria-label="Complaint tracker" className="mt-8">
      <h3 className="mb-3 font-serif text-xl font-semibold">Your tickets</h3>
      <DataTable
        caption="My maintenance complaints"
        columns={columns}
        rows={complaints}
        rowKey={(c) => c.id}
        emptyMessage="No tickets yet — raise your first maintenance request above."
      />

      {selected ? (
        <div className="mt-4 rounded-md border border-hairline bg-surface p-4" role="status">
          <p className="font-medium">
            {selected.title}{" "}
            <span className="text-ink-muted">· {STATUS_LABELS[selected.status]}</span>
          </p>
          <ol className="mt-3 flex flex-wrap items-center gap-2" aria-label="Ticket progress">
            {STATUS_ORDER.map((step, i) => (
              <li key={step} className="flex items-center gap-2">
                <span
                  className={
                    i <= selectedIndex
                      ? "rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-white"
                      : "rounded-full border border-hairline px-2.5 py-0.5 text-xs text-ink-muted"
                  }
                >
                  {STATUS_LABELS[step]}
                </span>
                {i < STATUS_ORDER.length - 1 ? (
                  <span aria-hidden="true" className="text-ink-muted">
                    →
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
          <div className="mt-3 space-y-1 text-sm">
            <p>
              <span className="text-ink-muted">SLA:</span> {slaCountdownLabel(selected, now)}
              {selected.slaDueAt ? ` (due ${new Date(selected.slaDueAt).toLocaleString()})` : ""}
            </p>
            {selected.assigneeLabel ? (
              <p>
                <span className="text-ink-muted">Technician:</span> {selected.assigneeLabel}
              </p>
            ) : null}
            {selected.resolutionNotes ? (
              <p>
                <span className="text-ink-muted">Resolution:</span> {selected.resolutionNotes}
              </p>
            ) : null}
            {selected.status === "RESOLVED" ? (
              <p>Please confirm the fix and close the ticket when you&apos;re satisfied.</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
