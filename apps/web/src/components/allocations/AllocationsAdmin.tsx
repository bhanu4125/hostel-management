"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { BedAllocationModal } from "./BedAllocationModal";
import { RoomSwapPanel } from "./RoomSwapPanel";
import { WaitlistQueue } from "./WaitlistQueue";
import type {
  AllocationView,
  BedOption,
  RoomSwapView,
  StudentOption,
  WaitlistEntryView,
} from "./allocation-types";
import type { AcType, RoomCategory } from "@/components/inventory/inventory-types";

export interface AllocationsAdminProps {
  allocations: AllocationView[];
  students: StudentOption[];
  vacantBeds: BedOption[];
  waitlist: WaitlistEntryView[];
  swaps: RoomSwapView[];
  currentUserId: string;
  currentUserRole: string;
  canAllocate: boolean;
  canReviewSwaps: boolean;
  isLoading?: boolean;
  onAssign: (values: {
    studentId: string;
    bedId: string;
    startDate: string;
    notes: string;
  }) => void;
  onVacate: (allocation: AllocationView) => void;
  onTransfer: (allocation: AllocationView, newBedId: string) => void;
  onJoinWaitlist: (values: { category: RoomCategory; acType: AcType | null }) => void;
  onCancelWaitlist: (entry: WaitlistEntryView) => void;
  onSubmitSwap: (values: {
    type: "MUTUAL" | "VACANT";
    partnerId?: string;
    targetBedId?: string;
    reason: string;
  }) => void;
  onAcceptSwap: (swap: RoomSwapView) => void;
  onCancelSwap: (swap: RoomSwapView) => void;
  onApproveSwap: (swap: RoomSwapView) => void;
  onRejectSwap: (swap: RoomSwapView, reason: string) => void;
}

function allocationBadge(status: AllocationView["status"]) {
  if (status === "ACTIVE") return <Badge tone="success">Active</Badge>;
  if (status === "ENDED") return <Badge tone="neutral">Ended</Badge>;
  if (status === "CANCELLED") return <Badge tone="danger">Cancelled</Badge>;
  return <Badge tone="warning">Waitlisted</Badge>;
}

/**
 * Allocations workspace: allocation table with assign/transfer/vacate,
 * the waitlist queue, and room-swap requests. Prop-driven so each panel is
 * unit-testable without the API.
 */
export function AllocationsAdmin(props: AllocationsAdminProps) {
  const [assignOpen, setAssignOpen] = useState(false);
  const [transferring, setTransferring] = useState<AllocationView | null>(null);
  const { allocations, canAllocate, isLoading = false } = props;

  const columns: DataTableColumn<AllocationView>[] = [
    {
      key: "studentLabel",
      header: "Student",
      sortable: true,
      render: (a) => a.studentLabel ?? a.studentId,
    },
    { key: "bedLabel", header: "Bed", sortable: true, render: (a) => a.bedLabel ?? a.bedId },
    { key: "status", header: "Status", render: (a) => allocationBadge(a.status) },
    {
      key: "startDate",
      header: "Start",
      sortable: true,
      render: (a) => new Date(a.startDate).toLocaleDateString(),
    },
    {
      key: "actions",
      header: "Actions",
      render: (a) =>
        canAllocate && a.status === "ACTIVE" ? (
          <span className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTransferring(a)}>
              Transfer…
            </Button>
            <Button variant="ghost" size="sm" onClick={() => props.onVacate(a)}>
              Vacate
            </Button>
          </span>
        ) : null,
    },
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Bed allocations</h2>
          <p className="text-sm text-ink-muted">
            Assign vacant beds, manage the waitlist, and review room swaps.
          </p>
        </div>
        {canAllocate ? (
          <Button size="sm" onClick={() => setAssignOpen(true)}>
            Assign bed
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading allocations…
        </p>
      ) : (
        <DataTable
          caption="Bed allocations"
          columns={columns}
          rows={allocations}
          rowKey={(a) => a.id}
          emptyMessage="No allocations yet — assign a vacant bed to get started."
        />
      )}

      <WaitlistQueue
        entries={props.waitlist}
        currentUserId={props.currentUserId}
        canManage={props.canAllocate}
        onJoin={props.onJoinWaitlist}
        onCancel={props.onCancelWaitlist}
      />

      <RoomSwapPanel
        swaps={props.swaps}
        students={props.students}
        vacantBeds={props.vacantBeds}
        currentUserId={props.currentUserId}
        isStudent={props.currentUserRole === "STUDENT"}
        canReview={props.canReviewSwaps}
        onSubmit={props.onSubmitSwap}
        onAccept={props.onAcceptSwap}
        onCancel={props.onCancelSwap}
        onApprove={props.onApproveSwap}
        onReject={props.onRejectSwap}
      />

      <BedAllocationModal
        open={assignOpen}
        mode="assign"
        students={props.students}
        vacantBeds={props.vacantBeds}
        onClose={() => setAssignOpen(false)}
        onAssign={props.onAssign}
        onTransfer={() => undefined}
      />
      <BedAllocationModal
        open={transferring !== null}
        mode="transfer"
        students={props.students}
        vacantBeds={props.vacantBeds.filter((bed) => bed.id !== transferring?.bedId)}
        fixedStudentLabel={transferring?.studentLabel}
        onClose={() => setTransferring(null)}
        onAssign={() => undefined}
        onTransfer={(values) => {
          if (transferring) props.onTransfer(transferring, values.newBedId);
        }}
      />
    </section>
  );
}
