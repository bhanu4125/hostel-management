import { notFound, validationError } from "../../common/errors.js";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { AuditService } from "../audit/audit.service.js";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { NightRollcallRepository } from "./night-rollcall.repository.js";
import { summarizeRollcall } from "./night-rollcall.summary.js";
import type {
  Actor,
  NightAttendanceRecord,
  RollcallEntryInput,
  RollcallSummary,
} from "./night-rollcall.types.js";

/**
 * Night roll-call service. Wardens/caretakers record a floor's attendance
 * in one batch (PRESENT / ON_LEAVE / ABSENT per resident); re-recording the
 * same student updates their row (upsert). The absentee summary counts
 * unmarked residents explicitly — silence is never treated as presence.
 */
export class NightRollcallService {
  constructor(
    private readonly repository: NightRollcallRepository,
    private readonly allocations: AllocationsRepository,
    private readonly rooms: RoomsRepository,
    private readonly blocks: BlocksRepository,
    private readonly audit?: Pick<AuditService, "record">,
  ) {}

  async recordBatch(
    actor: Actor,
    input: { date: Date; floorId: string; entries: RollcallEntryInput[] },
  ): Promise<NightAttendanceRecord[]> {
    const floor = await this.blocks.findFloorById(input.floorId);
    if (!floor) throw notFound("Floor");
    const date = dateOnly(input.date);

    const seen = new Set<string>();
    for (const entry of input.entries) {
      if (seen.has(entry.studentId)) {
        throw validationError(`Duplicate roll-call entry for student ${entry.studentId}`);
      }
      seen.add(entry.studentId);
    }

    const residentsByFloor = await this.residentsByFloor();
    const residents = new Set(residentsByFloor.get(input.floorId) ?? []);
    for (const entry of input.entries) {
      if (!residents.has(entry.studentId)) {
        throw validationError(`Student ${entry.studentId} is not an active resident of this floor`);
      }
    }

    const saved: NightAttendanceRecord[] = [];
    for (const entry of input.entries) {
      saved.push(
        await this.repository.upsert({
          date,
          floorId: input.floorId,
          studentId: entry.studentId,
          status: entry.status,
          markedById: actor.id,
          remarks: entry.remarks ?? null,
        }),
      );
    }
    await this.recordAudit(actor.id, saved, input.floorId, date);
    return saved;
  }

  async listRecords(dateValue: string, floorId?: string): Promise<NightAttendanceRecord[]> {
    return this.repository.listByDate(dateOnly(new Date(dateValue)), floorId);
  }

  async getSummary(dateValue: string, floorId?: string): Promise<RollcallSummary> {
    const date = dateOnly(new Date(dateValue));
    if (Number.isNaN(date.getTime())) {
      throw validationError("date must be a valid YYYY-MM-DD date");
    }
    const [residentsByFloor, records] = await Promise.all([
      this.residentsByFloor(),
      this.repository.listByDate(date, floorId),
    ]);
    return summarizeRollcall(
      date.toISOString().slice(0, 10),
      residentsByFloor,
      records,
      floorId ? [floorId] : undefined,
    );
  }

  /** Active allocations grouped by the floor of each student's bed. */
  private async residentsByFloor(): Promise<Map<string, string[]>> {
    const active = await this.allocations.list({ page: 1, limit: 10_000, status: "ACTIVE" });
    const bedFloor = new Map<string, string>();
    const grouped = new Map<string, string[]>();
    for (const allocation of active.allocations) {
      let floorId = bedFloor.get(allocation.bedId);
      if (!floorId) {
        const bed = await this.rooms.findBedById(allocation.bedId);
        if (!bed) continue;
        const room = await this.rooms.findRoomById(bed.roomId);
        if (!room) continue;
        floorId = room.floorId;
        bedFloor.set(allocation.bedId, floorId);
      }
      const list = grouped.get(floorId) ?? [];
      if (!list.includes(allocation.studentId)) list.push(allocation.studentId);
      grouped.set(floorId, list);
    }
    return grouped;
  }

  private async recordAudit(
    actorId: string,
    saved: NightAttendanceRecord[],
    floorId: string,
    date: Date,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      const counts = { PRESENT: 0, ON_LEAVE: 0, ABSENT: 0 } as Record<string, number>;
      for (const record of saved) counts[record.status] = (counts[record.status] ?? 0) + 1;
      await this.audit.record({
        actorId,
        action: "CREATE",
        entity: "NightAttendance",
        entityId: floorId,
        metadata: { date: date.toISOString().slice(0, 10), floorId, counts, total: saved.length },
      });
    } catch (error) {
      console.error("Failed to write roll-call audit entry", error);
    }
  }
}
