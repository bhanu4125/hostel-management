"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import type { GatePassStatus, GatePassView } from "./gatepass-types";
import { TYPE_LABELS, formatWindow } from "./gatepass-types";

export interface GatePassHistoryProps {
  passes: GatePassView[];
  currentUserId: string;
  isStudentView: boolean;
  onCancel: (pass: GatePassView) => void;
  onShowQr: (pass: GatePassView) => void;
}

function statusBadge(status: GatePassStatus) {
  if (status === "APPROVED") return <Badge tone="success">Approved</Badge>;
  if (status === "PENDING") return <Badge tone="warning">Pending</Badge>;
  if (status === "REJECTED") return <Badge tone="danger">Rejected</Badge>;
  if (status === "USED") return <Badge tone="accent">Completed</Badge>;
  if (status === "EXPIRED") return <Badge tone="neutral">Expired</Badge>;
  return <Badge tone="neutral">Cancelled</Badge>;
}

/** Pass history table with cancel (pending, own) and QR (approved) actions. */
export function GatePassHistory({
  passes,
  currentUserId,
  isStudentView,
  onCancel,
  onShowQr,
}: GatePassHistoryProps) {
  const columns: DataTableColumn<GatePassView>[] = [
    {
      key: "type",
      header: "Type",
      render: (pass) => TYPE_LABELS[pass.type],
    },
    { key: "window", header: "Window", render: (pass) => formatWindow(pass) },
    {
      key: "reason",
      header: "Reason / destination",
      render: (pass) => (
        <span>
          <span className="block">{pass.reason}</span>
          {pass.destination ? (
            <span className="block text-xs text-ink-muted">{pass.destination}</span>
          ) : null}
          {pass.rejectionReason ? (
            <span className="block text-xs text-danger">{pass.rejectionReason}</span>
          ) : null}
        </span>
      ),
    },
    { key: "status", header: "Status", render: (pass) => statusBadge(pass.status) },
    {
      key: "actions",
      header: "Actions",
      render: (pass) => (
        <span className="flex gap-2">
          {pass.status === "PENDING" && isStudentView && pass.studentId === currentUserId ? (
            <Button variant="ghost" size="sm" onClick={() => onCancel(pass)}>
              Cancel request
            </Button>
          ) : null}
          {pass.status === "APPROVED" ? (
            <Button variant="secondary" size="sm" onClick={() => onShowQr(pass)}>
              View QR
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <section aria-label="Gate pass history" className="mt-8">
      <h3 className="mb-3 font-serif text-xl font-semibold">Pass history</h3>
      <DataTable
        caption="Gate pass history"
        columns={columns}
        rows={passes}
        rowKey={(pass) => pass.id}
        emptyMessage="No gate passes yet — your requests and completed trips will appear here."
      />
    </section>
  );
}
