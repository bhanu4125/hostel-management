import { paginate } from "@hms/shared";
import { conflict, notFound, validationError } from "../../common/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { BedRecord } from "../rooms/rooms.types.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import { isDateAfter, parseIsoDate } from "./allocations.dates.js";
import type { AllocationsRepository } from "./allocations.repository.js";
import type {
  AllocationHooks,
  AllocationRecord,
  AssignBedInput,
  StudentLookup,
  TransferBedInput,
  VacateBedInput,
} from "./allocations.types.js";
import type { ListAllocationsQuery } from "./allocations.validator.js";

/**
 * Bed allocation core. Invariants:
 *  - one ACTIVE allocation per bed and per student (double-booking is a 409,
 *    and the Prisma adapter re-checks with a conditional bed update);
 *  - only ACTIVE student accounts can receive a bed, and only VACANT beds in
 *    active rooms can be assigned;
 *  - every mutation writes an AuditLog entry (best-effort: an audit outage is
 *    logged, never allowed to roll back a completed allocation);
 *  - vacating fires `onBedVacated` so the waitlist engine can auto-promote.
 */
export class AllocationsService {
  constructor(
    private readonly repository: AllocationsRepository,
    private readonly rooms: RoomsRepository,
    private readonly students: StudentLookup,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly hooks: AllocationHooks = {},
  ) {}

  async assignBed(actorId: string, input: AssignBedInput): Promise<AllocationRecord> {
    const student = await this.students.findUserById(input.studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Only student accounts can be allocated a bed");
    }
    if (!student.isActive) throw conflict("Student account is inactive");
    const bed = await this.requireBed(input.bedId);
    await this.assertBedAllocatable(bed);
    if (await this.repository.findActiveByBed(bed.id)) {
      throw conflict("Bed is already allocated to another student");
    }
    if (await this.repository.findActiveByStudent(student.id)) {
      throw conflict("Student already has an active bed allocation");
    }
    const record = await this.repository.assign({
      studentId: student.id,
      bedId: bed.id,
      startDate: parseIsoDate(input.startDate),
      notes: input.notes ?? null,
    });
    await this.recordAudit(actorId, "CREATE", record, { studentId: student.id, bedId: bed.id });
    await this.notifyAllocationsChanged();
    return record;
  }

  async vacateBed(
    actorId: string,
    allocationId: string,
    input: VacateBedInput = {},
  ): Promise<AllocationRecord> {
    const record = await this.finishAllocation(actorId, allocationId, input.endDate, "ENDED");
    await this.hooks.onBedVacated?.(record.bedId, actorId);
    await this.notifyAllocationsChanged();
    return record;
  }

  /** Admin cancellation: same bed-freeing effect as vacate, distinct audit status. */
  async cancelAllocation(
    actorId: string,
    allocationId: string,
    input: VacateBedInput = {},
  ): Promise<AllocationRecord> {
    const record = await this.finishAllocation(actorId, allocationId, input.endDate, "CANCELLED");
    await this.hooks.onBedVacated?.(record.bedId, actorId);
    await this.notifyAllocationsChanged();
    return record;
  }

  async transferBed(
    actorId: string,
    allocationId: string,
    input: TransferBedInput,
  ): Promise<AllocationRecord> {
    const record = await this.requireActiveAllocation(allocationId);
    if (input.newBedId === record.bedId) {
      throw validationError("Student is already allocated to that bed");
    }
    const target = await this.requireBed(input.newBedId);
    await this.assertBedAllocatable(target);
    if (await this.repository.findActiveByBed(target.id)) {
      throw conflict("Target bed is already allocated to another student");
    }
    const updated = await this.repository.transfer(record.id, target.id, parseIsoDate(input.date));
    if (!updated) throw notFound("Allocation");
    await this.recordAudit(actorId, "UPDATE", updated, {
      studentId: record.studentId,
      fromBedId: record.bedId,
      toBedId: target.id,
    });
    await this.notifyAllocationsChanged();
    return updated;
  }

  async getAllocation(id: string): Promise<AllocationRecord> {
    const record = await this.repository.findById(id);
    if (!record) throw notFound("Allocation");
    return record;
  }

  async listAllocations(query: ListAllocationsQuery) {
    const { allocations, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.bedId ? { bedId: query.bedId } : {}),
      ...(query.status ? { status: query.status } : {}),
    });
    return paginate(allocations, { page: query.page, limit: query.limit, total });
  }

  /** Best-effort cache invalidation: a cache outage never fails a mutation. */
  private async notifyAllocationsChanged(): Promise<void> {
    try {
      await this.hooks.onAllocationsChanged?.();
    } catch (error) {
      console.error("Allocation cache invalidation failed", error);
    }
  }

  private async finishAllocation(
    actorId: string,
    allocationId: string,
    endDateInput: string | undefined,
    targetStatus: "ENDED" | "CANCELLED",
  ): Promise<AllocationRecord> {
    const record = await this.requireActiveAllocation(allocationId);
    const endDate = parseIsoDate(endDateInput);
    if (!isDateAfter(endDate, record.startDate)) {
      throw validationError("End date cannot be before the allocation start date");
    }
    const updated = await this.repository.vacate(record.id, endDate, targetStatus);
    if (!updated) throw notFound("Allocation");
    await this.recordAudit(actorId, "STATUS_CHANGE", updated, {
      studentId: record.studentId,
      bedId: record.bedId,
      toStatus: targetStatus,
    });
    return updated;
  }

  private async requireActiveAllocation(id: string): Promise<AllocationRecord> {
    const record = await this.repository.findById(id);
    if (!record) throw notFound("Allocation");
    if (record.status !== "ACTIVE") {
      throw conflict(`Allocation is ${record.status.toLowerCase()} and cannot be changed`);
    }
    return record;
  }

  private async requireBed(id: string): Promise<BedRecord> {
    const bed = await this.rooms.findBedById(id);
    if (!bed) throw notFound("Bed");
    return bed;
  }

  private async assertBedAllocatable(bed: BedRecord): Promise<void> {
    if (!bed.isActive) throw conflict("Bed is inactive");
    if (bed.status === "MAINTENANCE") throw conflict("Bed is under maintenance");
    if (bed.status === "OCCUPIED") throw conflict("Bed is already occupied");
    if (bed.status === "RESERVED") throw conflict("Bed is reserved");
    const room = await this.rooms.findRoomById(bed.roomId);
    if (!room) throw notFound("Room");
    if (!room.isActive) throw conflict("Room is inactive");
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "UPDATE" | "STATUS_CHANGE",
    record: AllocationRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "Allocation",
        entityId: record.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write allocation audit entry", error);
    }
  }
}
