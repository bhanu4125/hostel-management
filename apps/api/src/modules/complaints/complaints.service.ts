import { paginate } from "@hms/shared";
import { AppError, conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { FileView, UploadInput } from "../files/files.types.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { ComplaintsRepository } from "./complaints.repository.js";
import { computeSlaDeadline, evaluateSla, isActivelyBreached } from "./complaints.sla.js";
import {
  assertCanAssign,
  assertCanClose,
  assertCanReopen,
  assertCanResolve,
  assertCanStart,
} from "./complaints.transitions.js";
import type {
  Actor,
  ComplaintRecord,
  ComplaintView,
  CreateComplaintInput,
} from "./complaints.types.js";
import type { ListComplaintsQuery, UpdateComplaintInput } from "./complaints.validator.js";

/** Narrow port to the files module storage (entityType "Complaint"). */
export interface ComplaintAttachmentStore {
  upload(actor: Actor, input: UploadInput): Promise<FileView>;
  listByEntity(actor: Actor, entityType: string, entityId: string): Promise<FileView[]>;
  getForActor(actor: Actor, id: string): Promise<FileView>;
  delete(actor: Actor, id: string): Promise<void>;
  forceDelete(actor: Actor, id: string): Promise<void>;
}

const ATTACHMENT_ENTITY_TYPE = "Complaint";
const ATTACHMENT_STAFF_ROLES = ["WARDEN", "ADMIN", "MESS_MANAGER", "CARETAKER"];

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
    private readonly notifyFn?: (input: {
      userId: string;
      title: string;
      body: string;
      entityType?: string | null;
      entityId?: string | null;
    }) => Promise<unknown>,
    private readonly attachments?: ComplaintAttachmentStore,
  ) {}

  private async notifyStudent(
    complaint: ComplaintRecord,
    title: string,
    body: string,
  ): Promise<void> {
    if (!this.notifyFn) return;
    try {
      await this.notifyFn({
        userId: complaint.studentId,
        title,
        body,
        entityType: "Complaint",
        entityId: complaint.id,
      });
    } catch {
      // Notifications are best-effort; never fail the transition.
    }
  }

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

  /**
   * Restore a soft-deleted complaint (warden/admin only). Deletion is now a
   * trash can, not a shredder: history, SLA fields and attachments survive.
   */
  async restoreComplaint(actor: Actor, id: string): Promise<ComplaintView> {
    if (actor.role !== "WARDEN" && actor.role !== "ADMIN") {
      throw forbidden("Only a warden or admin can restore deleted complaints");
    }
    const existing = await this.repository.findByIdIncludingDeleted(id);
    if (!existing) throw notFound("Complaint");
    if (existing.deletedAt === null) {
      throw conflict("This complaint is not deleted");
    }
    const restored = await this.repository.restoreById(id);
    if (!restored) throw notFound("Complaint");
    await this.recordAudit(actor.id, "UPDATE", restored, {
      studentId: restored.studentId,
      restored: true,
    });
    return this.toView(restored);
  }

  /** Staff-only trash listing (soft-deleted complaints), newest delete first. */
  async listDeletedComplaints(actor: Actor, page: number, limit: number) {
    if (actor.role === "STUDENT") {
      throw forbidden("Only staff can view deleted complaints");
    }
    const { complaints, total } = await this.repository.listDeleted(page, limit);
    return paginate(
      complaints.map((c) => this.toView(c)),
      { page, limit, total },
    );
  }

  /** Attach a photo/document to a complaint (files module storage). */
  async addAttachment(actor: Actor, id: string, input: UploadInput): Promise<FileView> {
    const complaint = await this.requireComplaint(id);
    this.assertAttachmentAccess(actor, complaint);
    if (complaint.status === "CLOSED") {
      throw conflict("A closed complaint cannot receive attachments");
    }
    if (complaint.studentId === actor.id && complaint.status !== "OPEN") {
      throw conflict("Students can only attach files to complaints that are still open");
    }
    const store = this.requireAttachmentStore();
    const stored = await store.upload(actor, {
      ...input,
      entityType: ATTACHMENT_ENTITY_TYPE,
      entityId: complaint.id,
    });
    await this.recordAudit(actor.id, "UPDATE", complaint, {
      studentId: complaint.studentId,
      attachmentId: stored.id,
    });
    return stored;
  }

  async listAttachments(actor: Actor, id: string): Promise<FileView[]> {
    const complaint = await this.requireComplaint(id);
    this.assertAttachmentAccess(actor, complaint);
    return this.requireAttachmentStore().listByEntity(actor, ATTACHMENT_ENTITY_TYPE, complaint.id);
  }

  async removeAttachment(actor: Actor, id: string, fileId: string): Promise<void> {
    const complaint = await this.requireComplaint(id);
    this.assertAttachmentAccess(actor, complaint);
    const store = this.requireAttachmentStore();
    const file = await store.getForActor(actor, fileId);
    if (file.entityType !== ATTACHMENT_ENTITY_TYPE || file.entityId !== complaint.id) {
      throw notFound("Attachment");
    }
    if (file.ownerId === actor.id) {
      await store.delete(actor, fileId);
    } else if (actor.role === "WARDEN" || actor.role === "ADMIN") {
      await store.forceDelete(actor, fileId);
    } else {
      throw forbidden("Only the file owner or a warden/admin can remove this attachment");
    }
  }

  private assertAttachmentAccess(actor: Actor, complaint: ComplaintRecord): void {
    const isOwner = complaint.studentId === actor.id;
    const isStaff = ATTACHMENT_STAFF_ROLES.includes(actor.role);
    if (!isOwner && !isStaff) {
      throw forbidden("Only the complainant or maintenance staff can access these attachments");
    }
  }

  private requireAttachmentStore(): ComplaintAttachmentStore {
    if (!this.attachments) {
      throw new AppError(500, "ATTACHMENTS_NOT_CONFIGURED", "File attachments are not configured");
    }
    return this.attachments;
  }

  /** Assign (or reassign) a technician: OPEN/ASSIGNED → ASSIGNED. */
  async assignComplaint(actor: Actor, id: string, assignedToId: string): Promise<ComplaintView> {
    const complaint = await this.requireComplaint(id);
    assertCanAssign(complaint);
    const assignee = await this.students.findUserById(assignedToId);
    if (!assignee) throw notFound("Technician");
    if (!assignee.isActive) throw conflict("Technician account is inactive");
    if (!["CARETAKER", "WARDEN", "ADMIN"].includes(assignee.role)) {
      throw validationError(
        "Complaints can only be assigned to caretaker, warden or admin accounts",
      );
    }
    const updated = await this.repository.update(id, {
      status: "ASSIGNED",
      assignedToId,
    });
    if (!updated) throw notFound("Complaint");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: complaint.studentId,
      fromStatus: complaint.status,
      toStatus: "ASSIGNED",
      assignedToId,
    });
    await this.notifyStudent(
      updated,
      "Complaint assigned",
      `A technician was assigned to "${updated.title}".`,
    );
    return this.toView(updated);
  }

  /** Technician begins work: ASSIGNED → IN_PROGRESS (assignee or warden/admin). */
  async startWork(actor: Actor, id: string): Promise<ComplaintView> {
    const complaint = await this.requireComplaint(id);
    this.assertTechnicianActor(actor, complaint);
    assertCanStart(complaint);
    const updated = await this.repository.update(id, { status: "IN_PROGRESS" });
    if (!updated) throw notFound("Complaint");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: complaint.studentId,
      fromStatus: complaint.status,
      toStatus: "IN_PROGRESS",
    });
    await this.notifyStudent(updated, "Work started", `Work has started on "${updated.title}".`);
    return this.toView(updated);
  }

  /** Technician resolves with mandatory notes: IN_PROGRESS → RESOLVED. */
  async resolveComplaint(
    actor: Actor,
    id: string,
    resolutionNotes: string,
  ): Promise<ComplaintView> {
    const notes = resolutionNotes?.trim();
    if (!notes) throw validationError("Resolution notes are required");
    const complaint = await this.requireComplaint(id);
    this.assertTechnicianActor(actor, complaint);
    assertCanResolve(complaint);
    const updated = await this.repository.update(id, {
      status: "RESOLVED",
      resolutionNotes: notes,
      resolvedAt: this.now(),
    });
    if (!updated) throw notFound("Complaint");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: complaint.studentId,
      fromStatus: complaint.status,
      toStatus: "RESOLVED",
    });
    await this.notifyStudent(
      updated,
      "Complaint resolved",
      `"${updated.title}" was resolved: ${notes}`,
    );
    return this.toView(updated);
  }

  /** Rework: RESOLVED → IN_PROGRESS by the assignee or staff. */
  async reopenComplaint(actor: Actor, id: string): Promise<ComplaintView> {
    const complaint = await this.requireComplaint(id);
    this.assertTechnicianActor(actor, complaint);
    assertCanReopen(complaint);
    const updated = await this.repository.update(id, {
      status: "IN_PROGRESS",
      resolvedAt: null,
    });
    if (!updated) throw notFound("Complaint");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: complaint.studentId,
      fromStatus: complaint.status,
      toStatus: "IN_PROGRESS",
      reopened: true,
    });
    await this.notifyStudent(
      updated,
      "Complaint reopened",
      `"${updated.title}" was reopened for rework.`,
    );
    return this.toView(updated);
  }

  /** Student (or staff) accepts the fix: RESOLVED → CLOSED. */
  async closeComplaint(actor: Actor, id: string): Promise<ComplaintView> {
    const complaint = await this.requireComplaint(id);
    const isOwner = complaint.studentId === actor.id;
    const isStaff = actor.role === "WARDEN" || actor.role === "ADMIN";
    if (!isOwner && !isStaff) {
      throw forbidden("Only the complainant or a warden/admin can close this complaint");
    }
    assertCanClose(complaint);
    const updated = await this.repository.update(id, {
      status: "CLOSED",
      closedAt: this.now(),
    });
    if (!updated) throw notFound("Complaint");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: complaint.studentId,
      fromStatus: complaint.status,
      toStatus: "CLOSED",
    });
    if (updated.assignedToId && updated.assignedToId !== actor.id && this.notifyFn) {
      try {
        await this.notifyFn({
          userId: updated.assignedToId,
          title: "Complaint closed",
          body: `"${updated.title}" was closed by the student.`,
          entityType: "Complaint",
          entityId: updated.id,
        });
      } catch {
        // Best-effort notification.
      }
    }
    return this.toView(updated);
  }

  private assertTechnicianActor(actor: Actor, complaint: ComplaintRecord): void {
    const isAssignee = complaint.assignedToId !== null && complaint.assignedToId === actor.id;
    const isStaff = actor.role === "WARDEN" || actor.role === "ADMIN";
    if (!isAssignee && !isStaff) {
      throw forbidden("Only the assigned technician or a warden/admin can do this");
    }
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
    // Drain each status in API-sized pages (the 100-row cap applies to the
    // repository port contract; never pull an unbounded page).
    const scans = await Promise.all(
      statuses.map(async (status) => {
        const collected: ComplaintRecord[] = [];
        let page = 1;
        for (;;) {
          const result = await this.repository.list({ page, limit: 100, status });
          collected.push(...result.complaints);
          if (result.complaints.length === 0 || collected.length >= result.total) break;
          page += 1;
        }
        return { complaints: collected };
      }),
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
