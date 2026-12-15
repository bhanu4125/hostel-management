import { validationError } from "../../common/errors.js";
import type { GatePassRecord, GatePassType } from "./gatepasses.types.js";

/**
 * Pure gate-pass window policy. Rules per pass type (all durations measured
 * exitAt → expectedReturnAt, calendar comparisons in UTC):
 *  - DAY_OUTING: 1h–12h, return on the same calendar date as exit.
 *  - OVERNIGHT:  >6h–48h, return on a later calendar date than exit.
 *  - HOME_LEAVE: 24h–14 days.
 * Every pass must start in the future and end after it starts.
 */
export const HOUR_MS = 60 * 60 * 1000;

export function durationHours(exitAt: Date, expectedReturnAt: Date): number {
  return (expectedReturnAt.getTime() - exitAt.getTime()) / HOUR_MS;
}

function sameUtcDate(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export function validateWindow(
  type: GatePassType,
  exitAt: Date,
  expectedReturnAt: Date,
  now: Date,
): void {
  if (Number.isNaN(exitAt.getTime()) || Number.isNaN(expectedReturnAt.getTime())) {
    throw validationError("exitAt and expectedReturnAt must be valid dates");
  }
  if (exitAt.getTime() <= now.getTime()) {
    throw validationError("exitAt must be in the future");
  }
  if (expectedReturnAt.getTime() <= exitAt.getTime()) {
    throw validationError("expectedReturnAt must be after exitAt");
  }
  const hours = durationHours(exitAt, expectedReturnAt);
  switch (type) {
    case "DAY_OUTING":
      if (hours < 1) throw validationError("A day outing must last at least 1 hour");
      if (hours > 12) throw validationError("A day outing cannot exceed 12 hours");
      if (!sameUtcDate(exitAt, expectedReturnAt)) {
        throw validationError(
          "A day outing must return on the same day it starts; use OVERNIGHT for later returns",
        );
      }
      break;
    case "OVERNIGHT":
      if (hours <= 6)
        throw validationError(
          "An overnight pass must last more than 6 hours; use DAY_OUTING for shorter trips",
        );
      if (hours > 48)
        throw validationError(
          "An overnight pass cannot exceed 48 hours; use HOME_LEAVE for longer trips",
        );
      if (sameUtcDate(exitAt, expectedReturnAt)) {
        throw validationError("An overnight pass must return on a later day than it starts");
      }
      break;
    case "HOME_LEAVE":
      if (hours < 24) throw validationError("Home leave must last at least 24 hours");
      if (hours > 14 * 24) throw validationError("Home leave cannot exceed 14 days");
      break;
  }
}

/** Half-open window overlap: [start, end) — back-to-back passes do not clash. */
export function windowsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

/**
 * A pass is "active" (blocks overlapping requests) while it is PENDING or
 * APPROVED-and-not-yet-returned. Terminal passes (USED/REJECTED/EXPIRED/
 * CANCELLED) never block.
 */
export function isActivePass(pass: GatePassRecord): boolean {
  if (pass.status === "PENDING") return true;
  if (pass.status === "APPROVED") return pass.actualReturnAt === null;
  return false;
}

export function findWindowConflict(
  existing: readonly GatePassRecord[],
  exitAt: Date,
  expectedReturnAt: Date,
): GatePassRecord | null {
  for (const pass of existing) {
    if (!isActivePass(pass)) continue;
    if (windowsOverlap(exitAt, expectedReturnAt, pass.exitAt, pass.expectedReturnAt)) {
      return pass;
    }
  }
  return null;
}
