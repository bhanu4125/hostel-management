import type { ComplaintPriority, ComplaintRecord, ComplaintStatus } from "./complaints.types.js";

/**
 * Priority-based SLA policy (pure).
 *  - URGENT: 4h · HIGH: 12h · MEDIUM (Standard): 24h · LOW: 72h.
 * Escalation grows with how far past the deadline the complaint is:
 *  L1 overdue at all · L2 overdue beyond half the window ·
 *  L3 overdue beyond the whole window. Terminal complaints are evaluated
 *  at their resolution time (a late resolution still counts as breached
 *  historically) but only unresolved ones appear in active breaches.
 */
export const SLA_HOURS_BY_PRIORITY: Record<ComplaintPriority, number> = {
  URGENT: 4,
  HIGH: 12,
  MEDIUM: 24,
  LOW: 72,
};

export type EscalationLevel = 0 | 1 | 2 | 3;

export interface SlaEvaluation {
  slaDueAt: Date;
  windowHours: number;
  isBreached: boolean;
  overdueMinutes: number;
  escalationLevel: EscalationLevel;
}

const TERMINAL: ComplaintStatus[] = ["RESOLVED", "CLOSED"];

export function computeSlaDeadline(createdAt: Date, priority: ComplaintPriority): Date {
  return new Date(createdAt.getTime() + SLA_HOURS_BY_PRIORITY[priority] * 3_600_000);
}

export function evaluateSla(
  complaint: Pick<ComplaintRecord, "createdAt" | "priority" | "slaDueAt" | "status" | "resolvedAt">,
  now: Date,
): SlaEvaluation {
  const windowHours = SLA_HOURS_BY_PRIORITY[complaint.priority];
  const slaDueAt =
    complaint.slaDueAt ?? computeSlaDeadline(complaint.createdAt, complaint.priority);
  const isTerminal = TERMINAL.includes(complaint.status);
  const reference = isTerminal && complaint.resolvedAt ? complaint.resolvedAt : now;
  const overdueMs = reference.getTime() - slaDueAt.getTime();
  const overdueMinutes = Math.max(0, Math.floor(overdueMs / 60_000));
  const isBreached = overdueMs > 0;
  let escalationLevel: EscalationLevel = 0;
  if (isBreached) {
    const windowMs = windowHours * 3_600_000;
    if (overdueMs > windowMs) escalationLevel = 3;
    else if (overdueMs > windowMs / 2) escalationLevel = 2;
    else escalationLevel = 1;
  }
  return { slaDueAt, windowHours, isBreached, overdueMinutes, escalationLevel };
}

export function isActivelyBreached(
  complaint: Pick<ComplaintRecord, "createdAt" | "priority" | "slaDueAt" | "status" | "resolvedAt">,
  now: Date,
): boolean {
  if (TERMINAL.includes(complaint.status)) return false;
  return evaluateSla(complaint, now).isBreached;
}
