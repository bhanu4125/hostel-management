import { notFound, validationError } from "../../common/errors.js";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { AuditService } from "../audit/audit.service.js";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import type { RoomsRepository } from "../rooms/rooms.repository.js";
import type { NoticesRepository } from "./notices.repository.js";
import { isNoticeVisible, sortFeed, type ViewerTarget } from "./notices.targeting.js";
import type {
  Actor,
  CreateNoticeInput,
  NoticeRecord,
  NoticeView,
  UpdateNoticeCommand,
} from "./notices.types.js";

/**
 * Notice board service. Wardens/admins publish to ALL hostel, a block, or a
 * floor; students resolve their own block/floor from their active bed
 * allocation and see exactly their targeted feed (expired hidden by
 * default, pinned first).
 */
export class NoticesService {
  constructor(
    private readonly repository: NoticesRepository,
    private readonly blocks: BlocksRepository,
    private readonly allocations?: AllocationsRepository,
    private readonly rooms?: RoomsRepository,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createNotice(actor: Actor, input: CreateNoticeInput): Promise<NoticeView> {
    const resolved = await this.resolveAudience(input);
    if (input.expiresAt !== null && input.expiresAt.getTime() <= this.now().getTime()) {
      throw validationError("expiresAt must be in the future");
    }
    const notice = await this.repository.create({ ...input, ...resolved, publishedById: actor.id });
    await this.recordAudit(actor.id, "CREATE", notice, { audience: notice.audience });
    return notice;
  }

  async getFeed(actor: Actor, includeExpired = false): Promise<NoticeView[]> {
    const target = await this.targetFor(actor);
    const now = this.now();
    const all = await this.repository.listAll();
    const visible = all.filter((notice) => {
      if (actor.role !== "STUDENT") {
        return (
          includeExpired || notice.expiresAt === null || notice.expiresAt.getTime() >= now.getTime()
        );
      }
      return isNoticeVisible(notice, target, now, includeExpired);
    });
    return sortFeed(visible);
  }

  async updateNotice(actor: Actor, id: string, input: UpdateNoticeCommand): Promise<NoticeView> {
    const existing = await this.requireNotice(id);
    const audience = input.audience ?? existing.audience;
    const blockId = input.blockId !== undefined ? input.blockId : existing.blockId;
    const floorId = input.floorId !== undefined ? input.floorId : existing.floorId;
    const resolved = await this.resolveAudience({ audience, blockId, floorId });
    if (
      input.expiresAt !== undefined &&
      input.expiresAt !== null &&
      input.expiresAt.getTime() <= this.now().getTime()
    ) {
      throw validationError("expiresAt must be in the future");
    }
    const updated = await this.repository.update(id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      audience: resolved.audience,
      blockId: resolved.blockId,
      floorId: resolved.floorId,
      ...(input.isPinned !== undefined ? { isPinned: input.isPinned } : {}),
      ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    });
    if (!updated) throw notFound("Notice");
    await this.recordAudit(actor.id, "UPDATE", updated, { audience: updated.audience });
    return updated;
  }

  async deleteNotice(actor: Actor, id: string): Promise<NoticeRecord> {
    const notice = await this.requireNotice(id);
    const deleted = await this.repository.deleteById(id);
    if (!deleted) throw notFound("Notice");
    await this.recordAudit(actor.id, "DELETE", notice, { audience: notice.audience });
    return notice;
  }

  /** Normalizes audience targets and verifies referenced block/floor exist. */
  private async resolveAudience(input: {
    audience: NoticeRecord["audience"];
    blockId: string | null;
    floorId: string | null;
  }): Promise<{
    audience: NoticeRecord["audience"];
    blockId: string | null;
    floorId: string | null;
  }> {
    if (input.audience === "ALL") {
      return { audience: "ALL", blockId: null, floorId: null };
    }
    if (input.audience === "BLOCK") {
      if (!input.blockId) throw validationError("blockId is required for BLOCK notices");
      const block = await this.blocks.findBlockById(input.blockId);
      if (!block) throw notFound("Block");
      return { audience: "BLOCK", blockId: input.blockId, floorId: null };
    }
    if (!input.floorId) throw validationError("floorId is required for FLOOR notices");
    const floor = await this.blocks.findFloorById(input.floorId);
    if (!floor) throw notFound("Floor");
    return { audience: "FLOOR", blockId: null, floorId: input.floorId };
  }

  /** A student's block/floor derived from their active bed allocation. */
  private async targetFor(actor: Actor): Promise<ViewerTarget | null> {
    if (actor.role !== "STUDENT" || !this.allocations || !this.rooms) return null;
    const allocation = await this.allocations.findActiveByStudent(actor.id);
    if (!allocation) return { blockId: null, floorId: null };
    const bed = await this.rooms.findBedById(allocation.bedId);
    if (!bed) return { blockId: null, floorId: null };
    const room = await this.rooms.findRoomById(bed.roomId);
    if (!room) return { blockId: null, floorId: null };
    const floor = await this.blocks.findFloorById(room.floorId);
    return { blockId: floor?.blockId ?? null, floorId: room.floorId };
  }

  async requireNotice(id: string): Promise<NoticeRecord> {
    const notice = await this.repository.findById(id);
    if (!notice) throw notFound("Notice");
    return notice;
  }

  private async recordAudit(
    actorId: string,
    action: "CREATE" | "UPDATE" | "DELETE",
    notice: NoticeRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({ actorId, action, entity: "Notice", entityId: notice.id, metadata });
    } catch (error) {
      console.error("Failed to write notice audit entry", error);
    }
  }
}
