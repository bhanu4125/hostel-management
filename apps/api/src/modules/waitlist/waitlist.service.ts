import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import { parseIsoDate } from "../allocations/allocations.dates.js";
import type { AuditService } from "../audit/audit.service.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import { computePositions, isEligibleForBed } from "./waitlist.queue.js";
import type { WaitlistRepository } from "./waitlist.repository.js";
import type {
  JoinWaitlistInput,
  PromotionResult,
  WaitlistEntryRecord,
  WaitlistView,
} from "./waitlist.types.js";
import type { ListWaitlistQuery } from "./waitlist.validator.js";

export interface Actor {
  id: string;
  role: string;
}

/**
 * Waitlist engine. Students queue for a room category (optionally an AC
 * preference); when a bed is vacated, the allocations service fires
 * `promoteForVacatedBed`, which assigns the first eligible entry in FIFO
 * order and marks it PROMOTED. Ineligible entries (inactive account, already
 * housed, AC mismatch) are skipped — they never block the queue.
 */
export class WaitlistService {
  constructor(
    private readonly waitlist: WaitlistRepository,
    private readonly allocations: AllocationsRepository,
    private readonly rooms: RoomsRepository,
    private readonly students: StudentLookup,
    private readonly audit?: Pick<AuditService, "record">,
  ) {}

  async joinWaitlist(actor: Actor, input: JoinWaitlistInput): Promise<WaitlistView> {
    const studentId = input.studentId ?? actor.id;
    if (actor.role === "STUDENT" && studentId !== actor.id) {
      throw forbidden("Students can only join the waitlist for themselves");
    }
    const student = await this.students.findUserById(studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Only student accounts can join the waitlist");
    }
    if (!student.isActive) throw conflict("Student account is inactive");
    if (await this.allocations.findActiveByStudent(studentId)) {
      throw conflict("Student already has an active bed allocation");
    }
    if (await this.waitlist.findWaitingByStudent(studentId)) {
      throw conflict("Student is already on the waitlist");
    }
    const entry = await this.waitlist.create({
      studentId,
      category: input.category,
      acType: input.acType ?? null,
      notes: input.notes ?? null,
    });
    return this.toView(entry);
  }

  async listWaitlist(query: ListWaitlistQuery) {
    const { entries, total } = await this.waitlist.list({
      page: query.page,
      limit: query.limit,
      ...(query.status ? { status: query.status } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
    });
    const views = await this.withPositions(entries);
    return paginate(views, { page: query.page, limit: query.limit, total });
  }

  async getEntry(id: string): Promise<WaitlistView> {
    const entry = await this.waitlist.findById(id);
    if (!entry) throw notFound("Waitlist entry");
    return this.toView(entry);
  }

  async cancelEntry(actor: Actor, id: string): Promise<WaitlistView> {
    const entry = await this.waitlist.findById(id);
    if (!entry) throw notFound("Waitlist entry");
    if (actor.role === "STUDENT" && entry.studentId !== actor.id) {
      throw forbidden("Students can only cancel their own waitlist entry");
    }
    if (entry.status !== "WAITING") {
      throw conflict(`Waitlist entry is ${entry.status.toLowerCase()} and cannot be cancelled`);
    }
    const updated = await this.waitlist.updateStatus(id, "CANCELLED");
    if (!updated) throw notFound("Waitlist entry");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, { toStatus: "CANCELLED" });
    return this.toView(updated);
  }

  /**
   * Auto-promotion entry point, wired as the allocations `onBedVacated` hook.
   * Safe to call for any bed: non-vacant beds and empty queues are no-ops.
   */
  async promoteForVacatedBed(bedId: string, actorId: string): Promise<PromotionResult> {
    const bed = await this.rooms.findBedById(bedId);
    if (!bed) return { promoted: null, allocationId: null, bedId };
    const room = await this.rooms.findRoomById(bed.roomId);
    if (!room) return { promoted: null, allocationId: null, bedId };

    const candidates = await this.waitlist.listWaitingByCategory(room.category);
    for (const entry of candidates) {
      const student = await this.students.findUserById(entry.studentId);
      const hasActiveAllocation =
        (await this.allocations.findActiveByStudent(entry.studentId)) !== null;
      const eligible = isEligibleForBed(entry, {
        bed,
        room,
        student,
        hasActiveAllocation,
      });
      if (!eligible) continue;
      try {
        const allocation = await this.allocations.assign({
          studentId: entry.studentId,
          bedId: bed.id,
          startDate: parseIsoDate(undefined),
          notes: "Auto-promoted from waitlist",
        });
        const promoted = await this.waitlist.updateStatus(entry.id, "PROMOTED", bed.id);
        await this.recordAudit(actorId, "STATUS_CHANGE", promoted ?? entry, {
          studentId: entry.studentId,
          bedId: bed.id,
          allocationId: allocation.id,
          toStatus: "PROMOTED",
        });
        await this.recordAudit(actorId, "CREATE", allocation, {
          studentId: entry.studentId,
          bedId: bed.id,
          source: "waitlist-promotion",
        });
        return { promoted, allocationId: allocation.id, bedId };
      } catch {
        // Bed was taken concurrently; try the next eligible student only if
        // the bed is somehow still free, otherwise stop.
        const refreshed = await this.rooms.findBedById(bed.id);
        if (!refreshed || refreshed.status !== "VACANT") break;
      }
    }
    return { promoted: null, allocationId: null, bedId };
  }

  private async withPositions(entries: WaitlistEntryRecord[]): Promise<WaitlistView[]> {
    const waiting = await this.waitlist.listWaiting();
    const positions = computePositions(waiting);
    return entries.map((entry) => ({
      ...entry,
      position: entry.status === "WAITING" ? (positions.get(entry.id) ?? null) : null,
    }));
  }

  private async toView(entry: WaitlistEntryRecord): Promise<WaitlistView> {
    if (entry.status !== "WAITING") return { ...entry, position: null };
    const waiting = await this.waitlist.listWaitingByCategory(entry.category);
    const positions = computePositions(waiting);
    return { ...entry, position: positions.get(entry.id) ?? null };
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "STATUS_CHANGE",
    subject: { id: string },
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      const isAllocation = "bedId" in subject;
      await this.audit.record({
        actorId,
        action,
        entity: isAllocation ? "Allocation" : "WaitlistEntry",
        entityId: subject.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write waitlist audit entry", error);
    }
  }
}
