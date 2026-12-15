import type { BedRecord, RoomRecord } from "../rooms/rooms.types.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { WaitlistEntryRecord } from "./waitlist.types.js";

/**
 * Pure queue logic for the waitlist engine.
 *
 * Order is FIFO by creation time within a room category (stable for equal
 * timestamps, matching insertion order). Position shown to students is the
 * 1-based rank inside their category queue — AC preference affects
 * eligibility for a specific bed, not queue order.
 */
export function sortQueue(entries: readonly WaitlistEntryRecord[]): WaitlistEntryRecord[] {
  // Stable sort by creation time only: equal timestamps keep arrival order,
  // which is the FIFO contract. (Tie-breaking on UUID would scramble it.)
  return [...entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/** Map of entry id → 1-based position, computed per category over WAITING entries. */
export function computePositions(
  waitingEntries: readonly WaitlistEntryRecord[],
): Map<string, number> {
  const counters = new Map<string, number>();
  const positions = new Map<string, number>();
  for (const entry of sortQueue(waitingEntries)) {
    const next = (counters.get(entry.category) ?? 0) + 1;
    counters.set(entry.category, next);
    positions.set(entry.id, next);
  }
  return positions;
}

export interface EligibilityContext {
  bed: BedRecord;
  room: RoomRecord;
  student: { role: string; isActive: boolean } | null;
  hasActiveAllocation: boolean;
}

/**
 * An entry may take a freed bed only when: the bed is allocatable now, the
 * room category matches, the AC preference is satisfied (null = any), the
 * student account is an active STUDENT, and the student does not already
 * hold a bed. Ineligible entries are skipped, never blocking the queue.
 */
export function isEligibleForBed(entry: WaitlistEntryRecord, ctx: EligibilityContext): boolean {
  if (entry.status !== "WAITING") return false;
  if (!ctx.bed.isActive || ctx.bed.status !== "VACANT") return false;
  if (!ctx.room.isActive) return false;
  if (entry.category !== ctx.room.category) return false;
  if (entry.acType !== null && entry.acType !== ctx.room.acType) return false;
  if (!ctx.student || ctx.student.role !== "STUDENT" || !ctx.student.isActive) return false;
  if (ctx.hasActiveAllocation) return false;
  return true;
}

export type { StudentLookup };
