"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import type { BedOption, RoomSwapView, StudentOption } from "./allocation-types";

export interface RoomSwapPanelProps {
  swaps: RoomSwapView[];
  students: StudentOption[];
  vacantBeds: BedOption[];
  currentUserId: string;
  isStudent: boolean;
  canReview: boolean;
  onSubmit: (values: {
    type: "MUTUAL" | "VACANT";
    partnerId?: string;
    targetBedId?: string;
    reason: string;
  }) => void;
  onAccept: (swap: RoomSwapView) => void;
  onCancel: (swap: RoomSwapView) => void;
  onApprove: (swap: RoomSwapView) => void;
  onReject: (swap: RoomSwapView, reason: string) => void;
}

const selectClass =
  "h-10 rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

function statusBadge(status: RoomSwapView["status"]) {
  if (status === "APPROVED") return <Badge tone="success">Approved</Badge>;
  if (status === "REJECTED") return <Badge tone="danger">Rejected</Badge>;
  if (status === "CANCELLED") return <Badge tone="neutral">Cancelled</Badge>;
  if (status === "ACCEPTED") return <Badge tone="accent">Accepted</Badge>;
  return <Badge tone="warning">Pending</Badge>;
}

/**
 * Room-swap requests: students submit mutual (partner) or vacant-bed swaps;
 * the partner accepts mutual requests; wardens approve (atomic swap) or
 * reject with a reason.
 */
export function RoomSwapPanel({
  swaps,
  students,
  vacantBeds,
  currentUserId,
  isStudent,
  canReview,
  onSubmit,
  onAccept,
  onCancel,
  onApprove,
  onReject,
}: RoomSwapPanelProps) {
  const [type, setType] = useState<"MUTUAL" | "VACANT">("MUTUAL");
  const [partnerId, setPartnerId] = useState(students[0]?.id ?? "");
  const [targetBedId, setTargetBedId] = useState(vacantBeds[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    onSubmit({
      type,
      ...(type === "MUTUAL" ? { partnerId } : { targetBedId }),
      reason: reason.trim(),
    });
  }

  const columns: DataTableColumn<RoomSwapView>[] = [
    {
      key: "type",
      header: "Type",
      render: (swap) => (swap.type === "MUTUAL" ? "Mutual swap" : "Vacant bed"),
    },
    {
      key: "requesterLabel",
      header: "Requester → Partner",
      render: (swap) => (
        <span>
          {swap.requesterLabel ?? swap.requesterId}
          {swap.partnerLabel ? (
            <span className="text-ink-muted"> ↔ {swap.partnerLabel}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: "targetBedLabel",
      header: "Target bed",
      render: (swap) => swap.targetBedLabel ?? swap.targetBedId,
    },
    { key: "status", header: "Status", render: (swap) => statusBadge(swap.status) },
    {
      key: "actions",
      header: "Actions",
      render: (swap) => (
        <span className="flex flex-wrap gap-2">
          {swap.type === "MUTUAL" &&
          swap.status === "PENDING" &&
          swap.partnerId === currentUserId ? (
            <Button variant="secondary" size="sm" onClick={() => onAccept(swap)}>
              Accept swap
            </Button>
          ) : null}
          {(swap.status === "PENDING" || swap.status === "ACCEPTED") &&
          swap.requesterId === currentUserId ? (
            <Button variant="ghost" size="sm" onClick={() => onCancel(swap)}>
              Cancel
            </Button>
          ) : null}
          {canReview && (swap.status === "PENDING" || swap.status === "ACCEPTED") ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => onApprove(swap)}>
                Approve
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onReject(swap, rejectionReason.trim() || "Rejected by warden")}
              >
                Reject
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <section aria-label="Room swap requests" className="mt-10">
      <h3 className="font-serif text-xl font-semibold">Room swap requests</h3>
      <p className="mb-3 text-sm text-ink-muted">
        Mutual swaps need the partner&apos;s acceptance before a warden approves; approval swaps
        beds atomically.
      </p>
      <DataTable
        caption="Room swap requests"
        columns={columns}
        rows={swaps}
        rowKey={(swap) => swap.id}
        emptyMessage="No room-swap requests yet."
      />

      {isStudent ? (
        <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Swap type
            <select
              aria-label="Swap type"
              className={selectClass}
              value={type}
              onChange={(e) => setType(e.target.value as "MUTUAL" | "VACANT")}
            >
              <option value="MUTUAL">Mutual (with a partner)</option>
              <option value="VACANT">Move to a vacant bed</option>
            </select>
          </label>
          {type === "MUTUAL" ? (
            <label className="flex flex-col gap-1 text-sm font-medium">
              Swap partner
              <select
                aria-label="Swap partner"
                className={selectClass}
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
              >
                {students
                  .filter((student) => student.id !== currentUserId)
                  .map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.label}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label className="flex flex-col gap-1 text-sm font-medium">
              Target vacant bed
              <select
                aria-label="Target vacant bed"
                className={selectClass}
                value={targetBedId}
                onChange={(e) => setTargetBedId(e.target.value)}
              >
                {vacantBeds.map((bed) => (
                  <option key={bed.id} value={bed.id}>
                    {bed.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Input
            label="Reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Closer to labs…"
          />
          <Button type="submit" variant="secondary">
            Submit swap request
          </Button>
        </form>
      ) : null}

      {canReview ? (
        <div className="mt-4 max-w-sm">
          <Input
            label="Rejection reason (warden)"
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            hint="Used when you click Reject on a request."
            placeholder="e.g. Fee dues pending"
          />
        </div>
      ) : null}
    </section>
  );
}
