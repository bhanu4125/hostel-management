import { paginate } from "@hms/shared";
import { AppError, conflict, forbidden, notFound, validationError } from "../../common/errors.js";
/** Richer student projection used by the QR preview (name/email for the gate card). */
export interface GatePassStudentLookup {
  findUserById(
    id: string,
  ): Promise<{
    id: string;
    fullName: string;
    email: string;
    role: string;
    isActive: boolean;
  } | null>;
}

/** Optional live context for scanner previews (current room label). */
export interface GatePassContext {
  allocations?: {
    findActiveByStudent(studentId: string): Promise<{ bedId: string } | null>;
  };
  rooms?: Pick<RoomsRepository, "findBedById" | "findRoomById">;
}
import type { AuditService } from "../audit/audit.service.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import { createGatePassToken, verifyGatePassToken, type QrTokenPayload } from "./gatepasses.qr.js";
import { findWindowConflict, validateWindow } from "./gatepasses.policy.js";
import {
  assertCanApprove,
  assertCanReject,
  assertNotSelfReview,
} from "./gatepasses.transitions.js";
import type { GatePassesRepository } from "./gatepasses.repository.js";
import type {
  Actor,
  CreateGatePassCommand,
  GateDirection,
  GatePassRecord,
  GatePreview,
  QrIssueResult,
} from "./gatepasses.types.js";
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
    private readonly students: GatePassStudentLookup,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
    private readonly qrSecret?: string,
    private readonly context: GatePassContext = {},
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

  /**
   * Issues the signed QR token for an APPROVED pass (owner or staff-adjacent
   * readers via route permission + ownership check in getPass semantics).
   */
  async issueQrToken(actor: Actor, id: string): Promise<QrIssueResult> {
    const pass = await this.getPass(actor, id);
    if (pass.status !== "APPROVED") {
      throw conflict(
        pass.status === "PENDING"
          ? "Gate pass is not approved yet"
          : `A ${pass.status.toLowerCase().replace(/_/g, " ")} pass has no QR token`,
      );
    }
    const secret = this.requireQrSecret();
    return {
      pass,
      qrToken: createGatePassToken(pass, secret, this.now()),
      expiresAt: pass.expectedReturnAt,
    };
  }

  /** Scanner preview: verify signature and describe the pass + student + room. */
  async previewByToken(token: string): Promise<GatePreview> {
    const { pass } = await this.verifiedPass(token);
    const now = this.now();
    const studentRecord = await this.students.findUserById(pass.studentId);
    const lateMinutes =
      pass.actualReturnAt === null && now.getTime() > pass.expectedReturnAt.getTime()
        ? Math.floor((now.getTime() - pass.expectedReturnAt.getTime()) / 60000)
        : 0;
    return {
      pass,
      direction: this.directionOf(pass),
      student: studentRecord
        ? { id: studentRecord.id, fullName: studentRecord.fullName, email: studentRecord.email }
        : null,
      roomLabel: await this.roomLabelFor(pass.studentId),
      isLate: lateMinutes > 0,
      lateMinutes,
    };
  }

  /**
   * Security check-out: records the exact exit timestamp. A pass can be
   * checked out from 30 minutes before its window until its expected
   * return; after that the window has ended.
   */
  async checkoutByToken(actor: Actor, token: string): Promise<GatePreview> {
    const { pass } = await this.verifiedPass(token);
    const now = this.now();
    if (pass.status !== "APPROVED") {
      throw conflict(
        `A ${pass.status.toLowerCase().replace(/_/g, " ")} pass cannot be checked out`,
      );
    }
    if (pass.checkedOutAt !== null) {
      throw conflict("Student has already been checked out for this pass");
    }
    if (now.getTime() < pass.exitAt.getTime() - 30 * 60 * 1000) {
      throw conflict("Too early to check out — gate opens 30 minutes before the pass window");
    }
    if (now.getTime() > pass.expectedReturnAt.getTime()) {
      throw conflict("Pass window has ended; check-out is no longer possible");
    }
    const updated = await this.repository.update(pass.id, {
      checkedOutAt: now,
      checkedOutById: actor.id,
    });
    if (!updated) throw notFound("Gate pass");
    await this.recordAudit(actor.id, "UPDATE", updated, {
      studentId: pass.studentId,
      checkedOutAt: now.toISOString(),
    });
    return this.previewFor(updated);
  }

  /**
   * Security check-in: records the exact return timestamp and completes the
   * pass (USED). Late returns are accepted here — the curfew detector
   * (PR #31) flags them from the recorded timestamps.
   */
  async checkinByToken(actor: Actor, token: string): Promise<GatePreview> {
    const { pass } = await this.verifiedPass(token);
    const now = this.now();
    if (pass.status !== "APPROVED" || pass.checkedOutAt === null || pass.actualReturnAt !== null) {
      throw conflict("This pass is not currently checked out");
    }
    const lateMinutes = Math.max(
      0,
      Math.floor((now.getTime() - pass.expectedReturnAt.getTime()) / 60000),
    );
    const updated = await this.repository.update(pass.id, {
      actualReturnAt: now,
      checkedInById: actor.id,
      status: "USED",
    });
    if (!updated) throw notFound("Gate pass");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: pass.studentId,
      toStatus: "USED",
      checkedInAt: now.toISOString(),
      lateMinutes,
    });
    return this.previewFor(updated);
  }

  private directionOf(pass: GatePassRecord): GateDirection {
    if (pass.actualReturnAt !== null || pass.status === "USED") return "COMPLETED";
    return pass.checkedOutAt !== null ? "CHECKIN" : "CHECKOUT";
  }

  private async previewFor(pass: GatePassRecord): Promise<GatePreview> {
    const studentRecord = await this.students.findUserById(pass.studentId);
    const lateMinutes =
      pass.actualReturnAt !== null &&
      pass.actualReturnAt.getTime() > pass.expectedReturnAt.getTime()
        ? Math.floor((pass.actualReturnAt.getTime() - pass.expectedReturnAt.getTime()) / 60000)
        : 0;
    return {
      pass,
      direction: this.directionOf(pass),
      student: studentRecord
        ? { id: studentRecord.id, fullName: studentRecord.fullName, email: studentRecord.email }
        : null,
      roomLabel: await this.roomLabelFor(pass.studentId),
      isLate: lateMinutes > 0,
      lateMinutes,
    };
  }

  private async roomLabelFor(studentId: string): Promise<string | null> {
    const allocations = this.context.allocations;
    const rooms = this.context.rooms;
    if (!allocations || !rooms) return null;
    const allocation = await allocations.findActiveByStudent(studentId);
    if (!allocation) return null;
    const bed = await rooms.findBedById(allocation.bedId);
    if (!bed) return null;
    const room = await rooms.findRoomById(bed.roomId);
    return room ? `Room ${room.roomNumber} · Bed ${bed.bedNumber}` : null;
  }

  private requireQrSecret(): string {
    if (!this.qrSecret) {
      throw new AppError(500, "QR_NOT_CONFIGURED", "QR signing is not configured on this server");
    }
    return this.qrSecret;
  }

  private async verifiedPass(
    token: string,
  ): Promise<{ pass: GatePassRecord; payload: QrTokenPayload }> {
    const secret = this.requireQrSecret();
    const result = verifyGatePassToken(token, secret, this.now());
    if (!result.valid) {
      throw validationError(`Invalid gate pass QR: ${result.error}`);
    }
    const pass = await this.requirePass(result.payload.passId);
    if (pass.studentId !== result.payload.studentId) {
      throw validationError("Invalid gate pass QR: payload does not match the pass");
    }
    return { pass, payload: result.payload };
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
