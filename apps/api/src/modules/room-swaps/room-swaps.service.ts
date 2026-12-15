import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import { parseIsoDate } from "../allocations/allocations.dates.js";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { AllocationRecord } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { RoomSwapsRepository } from "./room-swaps.repository.js";
import type { RoomSwapRecord, SubmitRoomSwapInput } from "./room-swaps.types.js";
import type { ListRoomSwapsQuery } from "./room-swaps.validator.js";

export interface Actor {
  id: string;
  role: string;
}

/**
 * Room-swap workflow.
 *
 * MUTUAL: student A requests a swap with partner B → B accepts → warden
 * approves → the two allocations exchange beds atomically. VACANT: student
 * requests a specific vacant bed → warden approves → allocation transfers
 * atomically. Approval re-validates every assumption captured at submission
 * (current beds, target vacancy); a stale request fails with 409 and leaves
 * all allocations untouched.
 */
export class RoomSwapsService {
  constructor(
    private readonly swaps: RoomSwapsRepository,
    private readonly allocations: AllocationsRepository,
    private readonly rooms: RoomsRepository,
    private readonly audit?: Pick<AuditService, "record">,
  ) {}

  async submit(actor: Actor, input: SubmitRoomSwapInput): Promise<RoomSwapRecord> {
    if (actor.role !== "STUDENT") {
      throw forbidden("Only students can submit a room-swap request");
    }
    const allocation = await this.allocations.findActiveByStudent(actor.id);
    if (!allocation) throw conflict("You do not have an active bed allocation to swap");
    if (await this.swaps.findOpenByRequester(actor.id)) {
      throw conflict("You already have an open room-swap request");
    }

    if (input.type === "MUTUAL") {
      if (!input.partnerId) throw validationError("partnerId is required for a mutual swap");
      if (input.partnerId === actor.id) throw validationError("You cannot swap with yourself");
      const partnerAllocation = await this.allocations.findActiveByStudent(input.partnerId);
      if (!partnerAllocation) {
        throw conflict("The proposed swap partner does not have an active bed allocation");
      }
      return this.swaps.create({
        type: "MUTUAL",
        requesterId: actor.id,
        partnerId: input.partnerId,
        currentBedId: allocation.bedId,
        targetBedId: partnerAllocation.bedId,
        reason: input.reason ?? null,
      });
    }

    if (!input.targetBedId) throw validationError("targetBedId is required for a vacant-bed swap");
    if (input.targetBedId === allocation.bedId) {
      throw validationError("You are already allocated to that bed");
    }
    const target = await this.rooms.findBedById(input.targetBedId);
    if (!target) throw notFound("Bed");
    if (!target.isActive || target.status !== "VACANT") {
      throw conflict("Target bed is not vacant");
    }
    const room = await this.rooms.findRoomById(target.roomId);
    if (!room || !room.isActive) throw conflict("Target room is inactive");
    return this.swaps.create({
      type: "VACANT",
      requesterId: actor.id,
      partnerId: null,
      currentBedId: allocation.bedId,
      targetBedId: target.id,
      reason: input.reason ?? null,
    });
  }

  /** Partner consent for mutual swaps; vacant swaps skip this step. */
  async accept(actor: Actor, id: string): Promise<RoomSwapRecord> {
    const swap = await this.requireSwap(id);
    if (swap.type !== "MUTUAL") throw conflict("Only mutual swaps need partner acceptance");
    if (swap.partnerId !== actor.id)
      throw forbidden("Only the proposed partner can accept this swap");
    if (swap.status !== "PENDING") {
      throw conflict(`Swap request is ${swap.status.toLowerCase()} and cannot be accepted`);
    }
    await this.assertAllocationsUnchanged(swap);
    const updated = await this.swaps.updateStatus(id, {
      status: "ACCEPTED",
      partnerAcceptedAt: new Date(),
    });
    if (!updated) throw notFound("Room swap request");
    return updated;
  }

  async approve(actor: Actor, id: string): Promise<RoomSwapRecord> {
    const swap = await this.requireSwap(id);
    if (swap.type === "MUTUAL" && swap.status !== "ACCEPTED") {
      throw conflict("A mutual swap must be accepted by the partner before approval");
    }
    if (swap.type === "VACANT" && swap.status !== "PENDING") {
      throw conflict(`Swap request is ${swap.status.toLowerCase()} and cannot be approved`);
    }
    const [requesterAllocation, partnerAllocation] = await this.assertAllocationsUnchanged(swap);

    if (swap.type === "MUTUAL") {
      if (!partnerAllocation) throw conflict("Partner allocation is missing");
      const swapped = await this.allocations.swapAllocations(
        requesterAllocation.id,
        partnerAllocation.id,
      );
      if (!swapped) throw conflict("Allocations changed before the swap could be applied");
    } else {
      const target = await this.rooms.findBedById(swap.targetBedId);
      if (!target || !target.isActive || target.status !== "VACANT") {
        throw conflict("Target bed is no longer vacant");
      }
      const moved = await this.allocations.transfer(
        requesterAllocation.id,
        target.id,
        parseIsoDate(undefined),
      );
      if (!moved) throw conflict("Allocation changed before the swap could be applied");
    }

    const updated = await this.swaps.updateStatus(id, {
      status: "APPROVED",
      reviewedById: actor.id,
      reviewedAt: new Date(),
    });
    if (!updated) throw notFound("Room swap request");
    await this.recordAudit(actor.id, updated, {
      fromBedId: swap.currentBedId,
      toBedId: swap.targetBedId,
      type: swap.type,
      toStatus: "APPROVED",
    });
    return updated;
  }

  async reject(actor: Actor, id: string, reason: string): Promise<RoomSwapRecord> {
    const swap = await this.requireSwap(id);
    if (swap.status !== "PENDING" && swap.status !== "ACCEPTED") {
      throw conflict(`Swap request is ${swap.status.toLowerCase()} and cannot be rejected`);
    }
    const updated = await this.swaps.updateStatus(id, {
      status: "REJECTED",
      rejectionReason: reason,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    });
    if (!updated) throw notFound("Room swap request");
    await this.recordAudit(actor.id, updated, { toStatus: "REJECTED", reason });
    return updated;
  }

  async cancel(actor: Actor, id: string): Promise<RoomSwapRecord> {
    const swap = await this.requireSwap(id);
    if (swap.requesterId !== actor.id) {
      throw forbidden("Only the requester can cancel this swap request");
    }
    if (swap.status !== "PENDING" && swap.status !== "ACCEPTED") {
      throw conflict(`Swap request is ${swap.status.toLowerCase()} and cannot be cancelled`);
    }
    const updated = await this.swaps.updateStatus(id, { status: "CANCELLED" });
    if (!updated) throw notFound("Room swap request");
    return updated;
  }

  async getSwap(actor: Actor, id: string): Promise<RoomSwapRecord> {
    const swap = await this.requireSwap(id);
    if (actor.role === "STUDENT" && swap.requesterId !== actor.id && swap.partnerId !== actor.id) {
      throw forbidden("You can only view your own room-swap requests");
    }
    return swap;
  }

  async listSwaps(actor: Actor, query: ListRoomSwapsQuery) {
    const { requests, total } = await this.swaps.list({
      page: query.page,
      limit: query.limit,
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(actor.role === "STUDENT" ? { involvingStudentId: actor.id } : {}),
    });
    return paginate(requests, { page: query.page, limit: query.limit, total });
  }

  private async requireSwap(id: string): Promise<RoomSwapRecord> {
    const swap = await this.swaps.findById(id);
    if (!swap) throw notFound("Room swap request");
    return swap;
  }

  /**
   * Re-validates that both allocations still sit on the beds captured at
   * submission. Returns [requesterAllocation, partnerAllocation|null].
   */
  private async assertAllocationsUnchanged(
    swap: RoomSwapRecord,
  ): Promise<[AllocationRecord, AllocationRecord | null]> {
    const requesterAllocation = await this.allocations.findActiveByStudent(swap.requesterId);
    if (!requesterAllocation || requesterAllocation.bedId !== swap.currentBedId) {
      throw conflict("The requester's bed allocation has changed since submission");
    }
    if (swap.type === "MUTUAL") {
      if (!swap.partnerId) throw conflict("Mutual swap is missing its partner");
      const partnerAllocation = await this.allocations.findActiveByStudent(swap.partnerId);
      if (!partnerAllocation || partnerAllocation.bedId !== swap.targetBedId) {
        throw conflict("The partner's bed allocation has changed since submission");
      }
      return [requesterAllocation, partnerAllocation];
    }
    return [requesterAllocation, null];
  }

  private async recordAudit(
    actorId: string,
    swap: RoomSwapRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action: "STATUS_CHANGE",
        entity: "RoomSwapRequest",
        entityId: swap.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write room-swap audit entry", error);
    }
  }
}
