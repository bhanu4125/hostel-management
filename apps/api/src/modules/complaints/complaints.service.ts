import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { ComplaintsRepository } from "./complaints.repository.js";
import { computeSlaDeadline, evaluateSla, isActivelyBreached } from "./complaints.sla.js";
import type {
  Actor,
  ComplaintRecord,
  ComplaintView,
  CreateComplaintInput,
} from "./complaints.types.js";
import type { ListComplaintsQuery, UpdateComplaintInput } from "./complaints.validator.js";

/**
 * Complaint core: categorized tickets linked to a room and/or block.
 * Students file and edit their own tickets while OPEN; staff manage all.
 * SLA deadlines, assignment and the status state machine layer on in
 * PRs #44–#45.
 */
export class ComplaintsService {
  constructor(
    private readonly repository: ComplaintsRepository,
    private readonly students: StudentLookup,
    private readonly rooms?: RoomsRepository,
    private readonly blocks?: BlocksRepository,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createComplaint(actor: Actor, input: CreateComplaintInput): Promise<ComplaintView> {
    if (actor.role === "STUDENT" && input.studentId !== actor.id) {
      throw forbidden("Students can only file complaints for themselves");
    }
    const student = await this.students.findUserById(input.studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Only student accounts can file complaints");
    }
    if (!student.isActive) throw conflict("Student account is inactive");

    const resolved = await this.resolveRoomBlock(input.roomId, input.blockId);
    const complaint = await this.repository.create({
      ...input,
      ...resolved,
      slaDueAt: computeSlaDeadline(this.now(), input.priority),
    });
    await this.recordAudit(actor.id, "CREATE", complaint, {
      studentId: input.studentId,
      category: input.category,
      priority: input.priority,
      roomId: complaint.roomId,
      blockId: complaint.blockId,
    });
    return this.toView(complaint);
  }

  async listComplaints(actor: Actor, query: ListComplaintsQuery) {
    const studentId = actor.role === "STUDENT" ? actor.id : query.studentId;
    const { complaints, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(studentId ? { studentId } : {}),
      ...(query.roomId ? { roomId: query.roomId } : {}),
      ...(query.blockId ? { blockId: query.blockId } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.assignedToId ? { assignedToId: query.assignedToId } : {}),
    });
    return paginate(
      complaints.map((c) => this.toView(c)),
      { page: query.page, limit: query.limit, total },
    );
  }

  async getComplaint(actor: Actor, id: string): Promise<ComplaintView> {
    const complaint = await this.requireComplaint(id);
    if (actor.role === "STUDENT" && complaint.studentId !== actor.id) {
      throw forbidden("You can only view your own complaints");
    }
    return this.toView(complaint);
  }

  async updateComplaint(
    actor: Actor,
    id: string,
    input: UpdateComplaintInput,
  ): Promise<ComplaintView> {
    const complaint = await this.requireComplaint(id);
    const isOwner = complaint.studentId === actor.id;
    const isStaff = ["WARDEN", "ADMIN", "MESS_MANAGER", "CARETAKER"].includes(actor.role);
    if (!isOwner && !isStaff) {
      throw forbidden("Only the complainant or maintenance staff can edit this complaint");
    }
    if (complaint.status === "CLOSED") {
      throw conflict("A closed complaint cannot be edited");
    }
    if (isOwner && !isStaff && complaint.status !== "OPEN") {
      throw conflict("Students can only edit complaints that are still open");
    }

    const roomId = input.roomId !== undefined ? input.roomId : complaint.roomId;
    const blockId = input.blockId !== undefined ? input.blockId : complaint.blockId;
    const resolved = await this.resolveRoomBlock(roomId, blockId);

    const updated = await this.repository.update(id, {
      ...(input.priority !== undefined
        ? { slaDueAt: computeSlaDeadline(complaint.createdAt, input.priority) }
        : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      roomId: resolved.roomId,
      blockId: resolved.blockId,
    });
    if (!updated) throw notFound("Complaint");
    await this.recordAudit(actor.id, "UPDATE", updated, { studentId: complaint.studentId });
    return this.toView(updated);
  }

  async deleteComplaint(actor: Actor, id: string): Promise<ComplaintRecord> {
    const complaint = await this.requireComplaint(id);
    if (actor.role === "STUDENT") {
      throw forbidden("Students cannot delete complaints");
    }
    const deleted = await this.repository.deleteById(id);
    if (!deleted) throw notFound("Complaint");
    await this.recordAudit(actor.id, "DELETE", complaint, { studentId: complaint.studentId });
    return complaint;
  }

  /** Validates room/block links and derives the block from the room when omitted. */
  private async resolveRoomBlock(
    roomId: string | null,
    blockId: string | null,
  ): Promise<{ roomId: string | null; blockId: string | null }> {
    let derivedBlockId = blockId;
    if (roomId) {
      if (!this.rooms) throw validationError("Room validation is unavailable");
      const room = await this.rooms.findRoomById(roomId);
      if (!room) throw notFound("Room");
      if (this.blocks) {
        const floor = await this.blocks.findFloorById(room.floorId);
        if (!floor) throw notFound("Floor");
        if (derivedBlockId && derivedBlockId !== floor.blockId) {
          throw validationError("blockId does not match the room's block");
        }
        derivedBlockId = floor.blockId;
      }
    } else if (blockId && this.blocks) {
      const block = await this.blocks.findBlockById(blockId);
      if (!block) throw notFound("Block");
    }
    return { roomId, blockId: derivedBlockId };
  }

  async requireComplaint(id: string): Promise<ComplaintRecord> {
    const complaint = await this.repository.findById(id);
    if (!complaint) throw notFound("Complaint");
    return complaint;
  }

  /**
   * Active SLA breaches (unresolved and past deadline), most severe first.
   * Students only see breaches on their own tickets.
   */
  async getBreaches(actor: Actor): Promise<ComplaintView[]> {
    const now = this.now();
    const statuses = ["OPEN", "ASSIGNED", "IN_PROGRESS"] as const;
    const scans = await Promise.all(
      statuses.map((status) => this.repository.list({ page: 1, limit: 10_000, status })),
    );
    return scans
      .flatMap((s) => s.complaints)
      .filter(
        (c) => (actor.role !== "STUDENT" || c.studentId === actor.id) && isActivelyBreached(c, now),
      )
      .map((c) => this.toView(c))
      .sort((a, b) => b.escalationLevel - a.escalationLevel || b.overdueMinutes - a.overdueMinutes);
  }

  protected toView(complaint: ComplaintRecord): ComplaintView {
    const evaluation = evaluateSla(complaint, this.now());
    return {
      ...complaint,
      slaDueAt: evaluation.slaDueAt,
      isBreached: evaluation.isBreached,
      overdueMinutes: evaluation.overdueMinutes,
      escalationLevel: evaluation.escalationLevel,
    };
  }

  protected async recordAudit(
    actorId: string,
    action: "CREATE" | "UPDATE" | "DELETE" | "STATUS_CHANGE",
    complaint: ComplaintRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "Complaint",
        entityId: complaint.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write complaint audit entry", error);
    }
  }

  protected nowFn(): Date {
    return this.now();
  }
}
