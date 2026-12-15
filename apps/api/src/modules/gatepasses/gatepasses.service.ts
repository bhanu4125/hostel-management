import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import { findWindowConflict, validateWindow } from "./gatepasses.policy.js";
import {
  assertCanApprove,
  assertCanReject,
  assertNotSelfReview,
} from "./gatepasses.transitions.js";
import type { GatePassesRepository } from "./gatepasses.repository.js";
import type { Actor, CreateGatePassCommand, GatePassRecord } from "./gatepasses.types.js";
import type { ListGatePassesQuery } from "./gatepasses.validator.js";

/**
 * Gate-pass core: students (or wardens on their behalf) apply for a pass of
 * a given type/window; overlapping PENDING/APPROVED passes for the same
 * student are rejected. Approval, QR verification and curfew detection are
 * layered on by PRs #29–#31 via the same repository port.
 */
export class GatePassesService {
  constructor(
    private readonly repository: GatePassesRepository,
    private readonly students: StudentLookup,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createPass(actor: Actor, input: CreateGatePassCommand): Promise<GatePassRecord> {
    const studentId = input.studentId ?? actor.id;
    if (actor.role === "STUDENT" && studentId !== actor.id) {
      throw forbidden("Students can only apply for their own gate pass");
    }
    const student = await this.students.findUserById(studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Only student accounts can hold a gate pass");
    }
    if (!student.isActive) throw conflict("Student account is inactive");

    const exitAt = new Date(input.exitAt);
    const expectedReturnAt = new Date(input.expectedReturnAt);
    validateWindow(input.type, exitAt, expectedReturnAt, this.now());

    const existing = await this.repository.findByStudent(studentId);
    const clash = findWindowConflict(existing, exitAt, expectedReturnAt);
    if (clash) {
      throw conflict(
        `An active ${clash.type.replace(/_/g, " ").toLowerCase()} pass already covers this window`,
      );
    }

    const pass = await this.repository.create({
      studentId,
      type: input.type,
      reason: input.reason,
      destination: input.destination ?? null,
      exitAt,
      expectedReturnAt,
    });
    await this.recordAudit(actor.id, "CREATE", pass, {
      studentId,
      type: pass.type,
      exitAt: pass.exitAt.toISOString(),
      expectedReturnAt: pass.expectedReturnAt.toISOString(),
    });
    return pass;
  }

  async listPasses(actor: Actor, query: ListGatePassesQuery) {
    const studentId = actor.role === "STUDENT" ? actor.id : query.studentId;
    const { passes, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(studentId ? { studentId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
    });
    return paginate(passes, { page: query.page, limit: query.limit, total });
  }

  async getPass(actor: Actor, id: string): Promise<GatePassRecord> {
    const pass = await this.requirePass(id);
    if (actor.role === "STUDENT" && pass.studentId !== actor.id) {
      throw forbidden("You can only view your own gate passes");
    }
    return pass;
  }

  /**
   * Cancellation: the owning student may cancel a PENDING pass; wardens and
   * admins may also cancel APPROVED passes that have not been checked out.
   */
  async cancelPass(actor: Actor, id: string): Promise<GatePassRecord> {
    const pass = await this.requirePass(id);
    const isOwner = pass.studentId === actor.id;
    const isStaff = actor.role === "WARDEN" || actor.role === "ADMIN";
    if (!isOwner && !isStaff) {
      throw forbidden("Only the pass owner or a warden can cancel this pass");
    }
    if (pass.status === "PENDING") {
      // both owner and staff may cancel
    } else if (pass.status === "APPROVED" && isStaff) {
      // staff may cancel approved (not yet used) passes
    } else {
      throw conflict(
        `A ${pass.status.toLowerCase().replace(/_/g, " ")} pass cannot be cancelled${isOwner && pass.status === "APPROVED" ? " by the student" : ""}`,
      );
    }
    const updated = await this.repository.update(id, { status: "CANCELLED" });
    if (!updated) throw notFound("Gate pass");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: pass.studentId,
      fromStatus: pass.status,
      toStatus: "CANCELLED",
    });
    return updated;
  }

  /** Warden approval: PENDING → APPROVED with optional remarks. */
  async approvePass(actor: Actor, id: string, remarks?: string | null): Promise<GatePassRecord> {
    const pass = await this.requirePass(id);
    assertNotSelfReview(pass, actor.id);
    assertCanApprove(pass, this.now());
    const updated = await this.repository.update(id, {
      status: "APPROVED",
      approvedById: actor.id,
      approvedAt: this.now(),
      approvalRemarks: remarks?.trim() ? remarks.trim() : null,
      rejectionReason: null,
    });
    if (!updated) throw notFound("Gate pass");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: pass.studentId,
      fromStatus: "PENDING",
      toStatus: "APPROVED",
      remarks: updated.approvalRemarks,
    });
    return updated;
  }

  /** Warden rejection: PENDING → REJECTED with a mandatory reason. */
  async rejectPass(actor: Actor, id: string, reason: string): Promise<GatePassRecord> {
    const trimmed = reason?.trim();
    if (!trimmed) throw validationError("A rejection reason is required");
    const pass = await this.requirePass(id);
    assertNotSelfReview(pass, actor.id);
    assertCanReject(pass);
    const updated = await this.repository.update(id, {
      status: "REJECTED",
      approvedById: actor.id,
      rejectionReason: trimmed,
    });
    if (!updated) throw notFound("Gate pass");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: pass.studentId,
      fromStatus: "PENDING",
      toStatus: "REJECTED",
      reason: trimmed,
    });
    return updated;
  }

  async requirePass(id: string): Promise<GatePassRecord> {
    const pass = await this.repository.findById(id);
    if (!pass) throw notFound("Gate pass");
    return pass;
  }

  protected async recordAudit(
    actorId: string,
    action: "CREATE" | "STATUS_CHANGE" | "UPDATE",
    pass: GatePassRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "GatePass",
        entityId: pass.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write gate-pass audit entry", error);
    }
  }
}
