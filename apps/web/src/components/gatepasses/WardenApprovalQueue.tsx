"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { QuickRemarkModal } from "./QuickRemarkModal";
import type { CurfewAlertView, GatePassView } from "./gatepass-types";
import { TYPE_LABELS, formatOverdueMinutes, formatWindow } from "./gatepass-types";

type TabId = "pending" | "approved" | "overdue";

export interface WardenApprovalQueueProps {
  pending: GatePassView[];
  approved: GatePassView[];
  overdueAlerts: CurfewAlertView[];
  isLoading?: boolean;
  onApprove: (pass: GatePassView, remarks: string) => void;
  onReject: (pass: GatePassView, reason: string) => void;
}

function overdueBadge(kind: CurfewAlertView["kind"]) {
  if (kind === "OUT_OVERDUE") return <Badge tone="danger">Out — overdue</Badge>;
  if (kind === "LATE_RETURN") return <Badge tone="warning">Returned late</Badge>;
  return <Badge tone="neutral">Expired unused</Badge>;
}

/**
 * Warden approval queue with Pending / Approved / Overdue tabs. Decisions go
 * through the quick-remark modal; overdue rows come from the curfew alerts
 * endpoint (most overdue first, server-sorted).
 */
export function WardenApprovalQueue({
  pending,
  approved,
  overdueAlerts,
  isLoading = false,
  onApprove,
  onReject,
}: WardenApprovalQueueProps) {
  const [tab, setTab] = useState<TabId>("pending");
  const [deciding, setDeciding] = useState<{
    pass: GatePassView;
    action: "approve" | "reject";
  } | null>(null);

  const pendingColumns: DataTableColumn<GatePassView>[] = [
    {
      key: "studentLabel",
      header: "Student",
      sortable: true,
      render: (pass) => pass.studentLabel ?? pass.studentId,
    },
    { key: "type", header: "Type", render: (pass) => TYPE_LABELS[pass.type] },
    { key: "window", header: "Window", render: (pass) => formatWindow(pass) },
    {
      key: "reason",
      header: "Reason",
      render: (pass) => (
        <span>
          <span className="block">{pass.reason}</span>
          {pass.destination ? (
            <span className="block text-xs text-ink-muted">{pass.destination}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Decide",
      render: (pass) => (
        <span className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDeciding({ pass, action: "approve" })}
          >
            Approve
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDeciding({ pass, action: "reject" })}>
            Reject
          </Button>
        </span>
      ),
    },
  ];

  const approvedColumns: DataTableColumn<GatePassView>[] = [
    {
      key: "studentLabel",
      header: "Student",
      sortable: true,
      render: (pass) => pass.studentLabel ?? pass.studentId,
    },
    { key: "type", header: "Type", render: (pass) => TYPE_LABELS[pass.type] },
    { key: "window", header: "Window", render: (pass) => formatWindow(pass) },
    {
      key: "checkedOutAt",
      header: "Gate state",
      render: (pass) =>
        pass.checkedOutAt ? (
          <Badge tone="warning">
            Out since{" "}
            {new Date(pass.checkedOutAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Badge>
        ) : (
          <Badge tone="success">Not out yet</Badge>
        ),
    },
    {
      key: "approvalRemarks",
      header: "Remarks",
      render: (pass) => pass.approvalRemarks ?? "—",
    },
  ];

  const overdueColumns: DataTableColumn<CurfewAlertView>[] = [
    {
      key: "studentLabel",
      header: "Student",
      sortable: true,
      render: (alert) => alert.studentLabel ?? alert.studentId,
    },
    { key: "kind", header: "Alert", render: (alert) => overdueBadge(alert.kind) },
    { key: "type", header: "Type", render: (alert) => TYPE_LABELS[alert.type] },
    {
      key: "expectedReturnAt",
      header: "Expected return",
      render: (alert) => new Date(alert.expectedReturnAt).toLocaleString(),
    },
    {
      key: "overdueMinutes",
      header: "Overdue by",
      numeric: true,
      render: (alert) => formatOverdueMinutes(alert.overdueMinutes),
    },
  ];

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: "pending", label: "Pending", count: pending.length },
    { id: "approved", label: "Approved", count: approved.length },
    { id: "overdue", label: "Overdue", count: overdueAlerts.length },
  ];

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Gate pass approvals</h2>
        <p className="text-sm text-ink-muted">
          Decide pending requests, watch approved passes at the gate, and chase overdue returns.
        </p>
      </div>

      <div className="mb-4 flex gap-2" role="tablist" aria-label="Approval queue tabs">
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
          Loading approval queue…
        </p>
      ) : tab === "pending" ? (
        <DataTable
          caption="Pending gate passes"
          columns={pendingColumns}
          rows={pending}
          rowKey={(p) => p.id}
          emptyMessage="No pending requests — the queue is clear."
        />
      ) : tab === "approved" ? (
        <DataTable
          caption="Approved gate passes"
          columns={approvedColumns}
          rows={approved}
          rowKey={(p) => p.id}
          emptyMessage="No approved passes are currently open."
        />
      ) : (
        <DataTable
          caption="Overdue gate passes"
          columns={overdueColumns}
          rows={overdueAlerts}
          rowKey={(a) => a.passId}
          emptyMessage="Nobody is overdue — every student is back on time."
        />
      )}

      <QuickRemarkModal
        pass={deciding?.pass ?? null}
        action={deciding?.action ?? "approve"}
        onClose={() => setDeciding(null)}
        onSubmit={(pass, text) => {
          if (deciding?.action === "reject") onReject(pass, text);
          else onApprove(pass, text);
        }}
      />
    </section>
  );
}
