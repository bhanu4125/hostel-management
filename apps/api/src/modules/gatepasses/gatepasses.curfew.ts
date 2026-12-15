import type { CurfewAlert, CurfewAlertKind, GatePassRecord } from "./gatepasses.types.js";

/**
 * Curfew / overdue detector (pure). Given a set of passes and `now` it
 * derives three alert kinds:
 *  - OUT_OVERDUE:    approved, checked out, not yet back, past expected return;
 *  - EXPIRED_UNUSED: approved but never checked out and the window lapsed;
 *  - LATE_RETURN:    completed (USED) with actual return after expected return.
 * A grace period (minutes) absorbs minor clock/queue delays at the gate.
 */
export interface CurfewOptions {
  graceMinutes?: number;
  /** How far back to surface LATE_RETURN alerts, in hours. */
  lateWindowHours?: number;
}

function minutesLate(pass: GatePassRecord, at: Date, graceMinutes: number): number {
  const effectiveDeadline = pass.expectedReturnAt.getTime() + graceMinutes * 60_000;
  return Math.max(0, Math.floor((at.getTime() - effectiveDeadline) / 60_000));
}

function toAlert(pass: GatePassRecord, kind: CurfewAlertKind, overdueMinutes: number): CurfewAlert {
  return {
    passId: pass.id,
    studentId: pass.studentId,
    type: pass.type,
    kind,
    expectedReturnAt: pass.expectedReturnAt,
    checkedOutAt: pass.checkedOutAt,
    actualReturnAt: pass.actualReturnAt,
    overdueMinutes,
  };
}

export function detectCurfewAlerts(
  passes: readonly GatePassRecord[],
  now: Date,
  options: CurfewOptions = {},
): { active: CurfewAlert[]; lateReturns: CurfewAlert[] } {
  const graceMinutes = options.graceMinutes ?? 0;
  const lateSince = now.getTime() - (options.lateWindowHours ?? 168) * 3_600_000;
  const active: CurfewAlert[] = [];
  const lateReturns: CurfewAlert[] = [];

  for (const pass of passes) {
    if (pass.status === "APPROVED" && pass.actualReturnAt === null) {
      const overdue = minutesLate(pass, now, graceMinutes);
      const pastDeadline = now.getTime() > pass.expectedReturnAt.getTime() + graceMinutes * 60_000;
      if (!pastDeadline) continue;
      if (pass.checkedOutAt !== null) {
        active.push(toAlert(pass, "OUT_OVERDUE", overdue));
      } else {
        active.push(toAlert(pass, "EXPIRED_UNUSED", overdue));
      }
    } else if (
      pass.status === "USED" &&
      pass.actualReturnAt !== null &&
      pass.actualReturnAt.getTime() >= lateSince
    ) {
      const overdue = minutesLate(pass, pass.actualReturnAt, graceMinutes);
      if (overdue > 0) lateReturns.push(toAlert(pass, "LATE_RETURN", overdue));
    }
  }

  const bySeverity = (a: CurfewAlert, b: CurfewAlert): number => {
    const rank = (kind: CurfewAlertKind) =>
      kind === "OUT_OVERDUE" ? 0 : kind === "LATE_RETURN" ? 1 : 2;
    return rank(a.kind) - rank(b.kind) || b.overdueMinutes - a.overdueMinutes;
  };
  active.sort(bySeverity);
  lateReturns.sort(bySeverity);
  return { active, lateReturns };
}
