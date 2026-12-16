import { conflict } from "../../common/errors.js";
import type { ComplaintRecord, ComplaintStatus } from "./complaints.types.js";

/**
 * Technician workflow state machine:
 *   OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED
 * Reassignment keeps ASSIGNED; a resolved ticket may be reopened back to
 * IN_PROGRESS by the assignee (rework) before the student closes it.
 * CLOSED is terminal.
 */
export const ALLOWED_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  OPEN: ["ASSIGNED"],
  ASSIGNED: ["ASSIGNED", "IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["IN_PROGRESS", "CLOSED"],
  CLOSED: [],
};

export function assertTransition(complaint: ComplaintRecord, to: ComplaintStatus): void {
  if (!ALLOWED_TRANSITIONS[complaint.status].includes(to)) {
    throw conflict(
      `Cannot move a ${complaint.status.toLowerCase().replace(/_/g, " ")} complaint to ${to.toLowerCase().replace(/_/g, " ")}`,
    );
  }
}

export function assertCanAssign(complaint: ComplaintRecord): void {
  assertTransition(complaint, "ASSIGNED");
}

export function assertCanStart(complaint: ComplaintRecord): void {
  assertTransition(complaint, "IN_PROGRESS");
}

export function assertCanResolve(complaint: ComplaintRecord): void {
  assertTransition(complaint, "RESOLVED");
}

export function assertCanReopen(complaint: ComplaintRecord): void {
  assertTransition(complaint, "IN_PROGRESS");
}

export function assertCanClose(complaint: ComplaintRecord): void {
  assertTransition(complaint, "CLOSED");
}
