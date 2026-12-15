import { conflict } from "../../common/errors.js";
import type { GatePassRecord } from "./gatepasses.types.js";

/**
 * Pure status-transition guards for the approval workflow. Only PENDING
 * passes can be approved or rejected, and a pass whose whole window has
 * already elapsed can no longer be approved (it would be born expired).
 */
export function assertCanApprove(pass: GatePassRecord, now: Date): void {
  if (pass.status !== "PENDING") {
    throw conflict(`A ${pass.status.toLowerCase().replace(/_/g, " ")} pass cannot be approved`);
  }
  if (now.getTime() >= pass.expectedReturnAt.getTime()) {
    throw conflict("This pass window has already ended and can no longer be approved");
  }
}

export function assertCanReject(pass: GatePassRecord): void {
  if (pass.status !== "PENDING") {
    throw conflict(`A ${pass.status.toLowerCase().replace(/_/g, " ")} pass cannot be rejected`);
  }
}

export function assertNotSelfReview(pass: GatePassRecord, actorId: string): void {
  if (pass.studentId === actorId) {
    throw conflict("You cannot approve or reject your own gate pass");
  }
}
