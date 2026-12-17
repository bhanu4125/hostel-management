import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { VisitorsRepository } from "./visitors.repository.js";
import type {
  Actor,
  CreateVisitorInput,
  HostSummary,
  IdProofType,
  VisitorRecord,
  VisitorView,
} from "./visitors.types.js";
import type { ListVisitorsQuery } from "./visitors.validator.js";

export interface VisitorUserLookup {
  findUserById(id: string): Promise<{
    id: string;
    fullName: string;
    email: string;
    role: string;
    isActive: boolean;
  } | null>;
}

export interface HostSearchPort {
  listUsers(query: {
    page: number;
    limit: number;
    search?: string;
    role?: "STUDENT";
    isActive?: boolean;
  }): Promise<{
    users: { id: string; fullName: string; email: string; role: string; isActive: boolean }[];
    total: number;
  }>;
}

export interface VisitorContext {
  allocations?: {
    findActiveByStudent(studentId: string): Promise<{ bedId: string } | null>;
  };
  rooms?: Pick<RoomsRepository, "findBedById" | "findRoomById">;
}

/** Stores only the last 4 characters of an ID proof number, for privacy. */
export function maskIdProofNumber(number: string): string {
  const trimmed = number.trim();
  const last4 = trimmed.slice(-4);
  return `••••${last4}`;
}

/**
 * Visitor log service. Visitors are pre-registered (EXPECTED) by the host
 * student or security, then checked in/out by security. Check-in requires
 * ID proof (type + number; only a masked form is ever stored). Host lookup
 * powers the security desk's student search.
 */
export class VisitorsService {
  constructor(
    private readonly repository: VisitorsRepository,
    private readonly users: VisitorUserLookup,
    private readonly hostSearch?: HostSearchPort,
    private readonly context: VisitorContext = {},
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createVisitor(actor: Actor, input: CreateVisitorInput): Promise<VisitorView> {
    if (actor.role === "STUDENT" && input.hostId !== actor.id) {
      throw forbidden("Students can only register visitors for themselves");
    }
    const host = await this.users.findUserById(input.hostId);
    if (!host) throw notFound("Host student");
    if (host.role !== "STUDENT") {
      throw validationError("Visitors can only be hosted by student accounts");
    }
    if (!host.isActive) throw conflict("Host student account is inactive");

    const record = await this.repository.create({
      ...input,
      idProofNumberMasked: input.idProofNumber ? maskIdProofNumber(input.idProofNumber) : null,
    });
    await this.recordAudit(actor.id, "CREATE", record, {
      hostId: input.hostId,
      visitorName: input.visitorName,
      hasIdProof: record.idProofType !== null,
    });
    return this.toView(record, host);
  }

  async listVisitors(actor: Actor, query: ListVisitorsQuery) {
    const hostId = actor.role === "STUDENT" ? actor.id : query.hostId;
    const { visitors, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(hostId ? { hostId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from ? { from: new Date(query.from) } : {}),
      ...(query.to ? { to: new Date(query.to) } : {}),
    });
    // Dedupe host lookups within the page (many visitors share one host).
    const hostCache = new Map<string, Promise<{ fullName: string; email: string } | undefined>>();
    const views = await Promise.all(
      visitors.map(async (v) => {
        let cached = hostCache.get(v.hostId);
        if (!cached) {
          cached = this.users
            .findUserById(v.hostId)
            .then((host) => (host ? { fullName: host.fullName, email: host.email } : undefined));
          hostCache.set(v.hostId, cached);
        }
        return this.toView(v, await cached);
      }),
    );
    return paginate(views, { page: query.page, limit: query.limit, total });
  }

  async getVisitor(actor: Actor, id: string): Promise<VisitorView> {
    const record = await this.requireVisitor(id);
    if (actor.role === "STUDENT" && record.hostId !== actor.id) {
      throw forbidden("You can only view your own visitors");
    }
    return this.toView(record);
  }

  async checkIn(
    actor: Actor,
    id: string,
    proof?: { idProofType?: IdProofType | null; idProofNumber?: string | null },
  ): Promise<VisitorView> {
    const record = await this.requireVisitor(id);
    if (record.status !== "EXPECTED") {
      throw conflict(
        `A ${record.status.toLowerCase().replace(/_/g, " ")} visitor cannot be checked in`,
      );
    }
    const proofType = proof?.idProofType ?? record.idProofType;
    const proofNumber = proof?.idProofNumber ?? null;
    if (!proofType || (!proofNumber && !record.idProofNumberMasked)) {
      throw validationError("ID proof (type and number) is required to check in a visitor");
    }
    const now = this.now();
    const updated = await this.repository.update(id, {
      status: "CHECKED_IN",
      checkedInAt: now,
      idProofType: proofType,
      ...(proofNumber ? { idProofNumberMasked: maskIdProofNumber(proofNumber) } : {}),
    });
    if (!updated) throw notFound("Visitor");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      hostId: record.hostId,
      toStatus: "CHECKED_IN",
      checkedInAt: now.toISOString(),
    });
    return this.toView(updated);
  }

  async checkOut(actor: Actor, id: string): Promise<VisitorView> {
    const record = await this.requireVisitor(id);
    if (record.status !== "CHECKED_IN") {
      throw conflict("Only a checked-in visitor can be checked out");
    }
    const now = this.now();
    const updated = await this.repository.update(id, {
      status: "CHECKED_OUT",
      checkedOutAt: now,
    });
    if (!updated) throw notFound("Visitor");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      hostId: record.hostId,
      toStatus: "CHECKED_OUT",
      durationMinutes:
        updated.checkedInAt !== null
          ? Math.max(0, Math.floor((now.getTime() - updated.checkedInAt.getTime()) / 60_000))
          : null,
    });
    return this.toView(updated);
  }

  async cancelVisitor(actor: Actor, id: string): Promise<VisitorView> {
    const record = await this.requireVisitor(id);
    const isHost = record.hostId === actor.id;
    const isStaff = ["WARDEN", "ADMIN", "CARETAKER"].includes(actor.role);
    if (!isHost && !isStaff) {
      throw forbidden("Only the host student or security staff can cancel this visit");
    }
    if (record.status !== "EXPECTED") {
      throw conflict("Only an expected (not yet checked-in) visit can be cancelled");
    }
    const updated = await this.repository.update(id, { status: "CANCELLED" });
    if (!updated) throw notFound("Visitor");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      hostId: record.hostId,
      toStatus: "CANCELLED",
    });
    return this.toView(updated);
  }

  async deleteVisitor(actor: Actor, id: string): Promise<VisitorRecord> {
    const record = await this.requireVisitor(id);
    const deleted = await this.repository.deleteById(id);
    if (!deleted) throw notFound("Visitor");
    await this.recordAudit(actor.id, "DELETE", record, { hostId: record.hostId });
    return record;
  }

  /** Host student search for the security desk (name/email fragment). */
  async searchHosts(query: string): Promise<HostSummary[]> {
    if (!this.hostSearch) {
      throw validationError("Host search is not configured");
    }
    const { users } = await this.hostSearch.listUsers({
      page: 1,
      limit: 20,
      search: query,
      role: "STUDENT",
      isActive: true,
    });
    return Promise.all(
      users.map(async (user) => ({
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        roomLabel: await this.roomLabelFor(user.id),
      })),
    );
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

  async requireVisitor(id: string): Promise<VisitorRecord> {
    const visitor = await this.repository.findById(id);
    if (!visitor) throw notFound("Visitor");
    return visitor;
  }

  private async toView(
    record: VisitorRecord,
    knownHost?: { fullName: string; email: string },
  ): Promise<VisitorView> {
    let hostLabel: string | null = knownHost ? `${knownHost.fullName} (${knownHost.email})` : null;
    if (!hostLabel) {
      const host = await this.users.findUserById(record.hostId);
      hostLabel = host ? `${host.fullName} (${host.email})` : null;
    }
    const durationMinutes =
      record.checkedInAt !== null && record.checkedOutAt !== null
        ? Math.max(
            0,
            Math.floor((record.checkedOutAt.getTime() - record.checkedInAt.getTime()) / 60_000),
          )
        : null;
    return { ...record, hostLabel, durationMinutes };
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "DELETE" | "STATUS_CHANGE",
    record: VisitorRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "Visitor",
        entityId: record.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write visitor audit entry", error);
    }
  }
}
