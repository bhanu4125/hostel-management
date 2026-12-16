"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { StatusUpdateDrawer, type DrawerMode } from "./StatusUpdateDrawer";
import { CATEGORY_LABELS, STATUS_LABELS, formatOverdue } from "./complaint-types";
import type { ComplaintView } from "./complaint-types";

export interface MaintenancePortalProps {
  complaints: ComplaintView[];
  breaches: ComplaintView[];
  technicians: { id: string; label: string }[];
  currentUserId: string;
  canAssign: boolean;
  isLoading?: boolean;
  onAssign: (complaint: ComplaintView, technicianId: string) => void;
  onStart: (complaint: ComplaintView) => void;
  onResolve: (complaint: ComplaintView, notes: string) => void;
  onReopen: (complaint: ComplaintView) => void;
}

type TabId = "mine" | "open" | "breaches";

function escalationBadge(level: number) {
  if (level >= 3) return <Badge tone="danger">L3 · Critical</Badge>;
  if (level === 2) return <Badge tone="warning">L2 · Escalated</Badge>;
  if (level === 1) return <Badge tone="warning">L1 · Breached</Badge>;
  return <Badge tone="neutral">Within SLA</Badge>;
}

/**
 * Maintenance staff console: my assigned queue, the open queue for
 * assignment, and the warden SLA-breach overview — with a status drawer
 * for assign/resolve transitions.
 */
export function MaintenancePortal({
  complaints,
  breaches,
  technicians,
  currentUserId,
  canAssign,
  isLoading = false,
  onAssign,
  onStart,
  onResolve,
  onReopen,
}: MaintenancePortalProps) {
  const [tab, setTab] = useState<TabId>("mine");
  const [drawer, setDrawer] = useState<{ complaint: ComplaintView; mode: DrawerMode } | null>(null);

  const mine = complaints.filter((c) => c.assignedToId === currentUserId);
  const openQueue = complaints.filter((c) => c.status === "OPEN" || c.status === "ASSIGNED");
  const critical = breaches.filter((b) => b.escalationLevel >= 3).length;

  const queueColumns: DataTableColumn<ComplaintView>[] = [
    {
      key: "title",
      header: "Ticket",
      render: (c) => (
        <span>
          <span className="block font-medium">{c.title}</span>
          <span className="block text-xs text-ink-muted">
            {CATEGORY_LABELS[c.category]} · {c.roomLabel ?? "—"}
          </span>
        </span>
      ),
    },
    { key: "status", header: "Status", render: (c) => STATUS_LABELS[c.status] },
    {
      key: "sla",
      header: "SLA",
      render: (c) =>
        c.isBreached && c.status !== "RESOLVED" && c.status !== "CLOSED" ? (
          <Badge tone="danger">{formatOverdue(c.overdueMinutes)}</Badge>
        ) : (
          (c.slaDueAt?.slice(0, 16).replace("T", " ") ?? "—")
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (c) => (
        <span className="flex flex-wrap gap-2">
          {canAssign && (c.status === "OPEN" || c.status === "ASSIGNED") ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDrawer({ complaint: c, mode: "assign" })}
            >
              {c.status === "ASSIGNED" ? "Reassign" : "Assign"}
            </Button>
          ) : null}
          {c.status === "ASSIGNED" ? (
            <Button variant="secondary" size="sm" onClick={() => onStart(c)}>
              Start work
            </Button>
          ) : null}
          {c.status === "IN_PROGRESS" ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDrawer({ complaint: c, mode: "resolve" })}
            >
              Resolve…
            </Button>
          ) : null}
          {c.status === "RESOLVED" ? (
            <Button variant="ghost" size="sm" onClick={() => onReopen(c)}>
              Reopen
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  const breachColumns: DataTableColumn<ComplaintView>[] = [
    {
      key: "title",
      header: "Ticket",
      render: (c) => (
        <span>
          <span className="block font-medium">{c.title}</span>
          <span className="block text-xs text-ink-muted">{CATEGORY_LABELS[c.category]}</span>
        </span>
      ),
    },
    { key: "status", header: "Status", render: (c) => STATUS_LABELS[c.status] },
    { key: "escalation", header: "Escalation", render: (c) => escalationBadge(c.escalationLevel) },
    {
      key: "overdue",
      header: "Overdue by",
      numeric: true,
      render: (c) => formatOverdue(c.overdueMinutes),
    },
  ];

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: "mine", label: "My queue", count: mine.length },
    { id: "open", label: "Open queue", count: openQueue.length },
    { id: "breaches", label: "SLA breaches", count: breaches.length },
  ];

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Maintenance console</h2>
        <p className="text-sm text-ink-muted">
          {breaches.length} active SLA breach{breaches.length === 1 ? "" : "es"}
          {critical > 0 ? (
            <>
              {" "}
              · <span className="font-medium text-danger">{critical} critical (L3)</span>
            </>
          ) : null}
          .
        </p>
      </div>

      <div className="mb-4 flex gap-2" role="tablist" aria-label="Maintenance queues">
        {tabs.map((entry) => (
          <Button
            key={entry.id}
            variant={tab === entry.id ? "primary" : "secondary"}
            size="sm"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
          >
            {entry.label} ({entry.count})
          </Button>
        ))}
      </div>

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading maintenance queue…
        </p>
      ) : tab === "breaches" ? (
        <DataTable
          caption="SLA breaches overview"
          columns={breachColumns}
          rows={breaches}
          rowKey={(c) => c.id}
          emptyMessage="No SLA breaches — every open ticket is within its deadline."
        />
      ) : (
        <DataTable
          caption={tab === "mine" ? "Tickets assigned to me" : "Open maintenance queue"}
          columns={queueColumns}
          rows={tab === "mine" ? mine : openQueue}
          rowKey={(c) => c.id}
          emptyMessage={
            tab === "mine" ? "Nothing assigned to you right now." : "The open queue is clear."
          }
        />
      )}

      <StatusUpdateDrawer
        complaint={drawer?.complaint ?? null}
        mode={drawer?.mode ?? "assign"}
        technicians={technicians}
        onClose={() => setDrawer(null)}
        onAssign={onAssign}
        onResolve={onResolve}
      />
    </section>
  );
}
