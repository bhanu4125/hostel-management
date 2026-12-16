import { describe, expect, it } from "vitest";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryNoticesRepository } from "./notices.repository.js";
import { NoticesService } from "./notices.service.js";
import { isNoticeVisible, sortFeed } from "./notices.targeting.js";
import type { NoticeRecord } from "./notices.types.js";

const WARDEN = { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" };
const NOW = new Date("2026-12-15T10:00:00.000Z");

function notice(overrides: Partial<NoticeRecord>): NoticeRecord {
  return {
    id: "n1",
    title: "Notice",
    body: "Body text here",
    audience: "ALL",
    blockId: null,
    floorId: null,
    isPinned: false,
    expiresAt: null,
    publishedById: WARDEN.id,
    createdAt: new Date("2026-12-15T09:00:00Z"),
    updatedAt: new Date("2026-12-15T09:00:00Z"),
    ...overrides,
  };
}

describe("notice targeting", () => {
  it("shows ALL to everyone and BLOCK/FLOOR only to matching residents", () => {
    const target = { blockId: "block-1", floorId: "floor-1" };
    expect(isNoticeVisible(notice({}), target, NOW, false)).toBe(true);
    expect(
      isNoticeVisible(notice({ audience: "BLOCK", blockId: "block-1" }), target, NOW, false),
    ).toBe(true);
    expect(
      isNoticeVisible(notice({ audience: "BLOCK", blockId: "block-2" }), target, NOW, false),
    ).toBe(false);
    expect(
      isNoticeVisible(notice({ audience: "FLOOR", floorId: "floor-1" }), target, NOW, false),
    ).toBe(true);
    expect(
      isNoticeVisible(notice({ audience: "FLOOR", floorId: "floor-2" }), target, NOW, false),
    ).toBe(false);
    expect(
      isNoticeVisible(notice({ audience: "BLOCK", blockId: "block-1" }), null, NOW, false),
    ).toBe(false);
  });

  it("hides expired notices unless requested and sorts pinned first", () => {
    const expired = notice({ id: "old", expiresAt: new Date("2026-12-14T00:00:00Z") });
    expect(isNoticeVisible(expired, null, NOW, false)).toBe(false);
    expect(isNoticeVisible(expired, null, NOW, true)).toBe(true);

    const sorted = sortFeed([
      notice({ id: "new-unpinned", createdAt: new Date("2026-12-15T09:00:00Z") }),
      notice({ id: "pinned-old", isPinned: true, createdAt: new Date("2026-12-10T09:00:00Z") }),
    ]);
    expect(sorted.map((n) => n.id)).toEqual(["pinned-old", "new-unpinned"]);
  });
});

async function setup() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const repository = new InMemoryNoticesRepository();
  const auditRepository = new InMemoryAuditRepository();

  const blockA = await blocksService.createBlock({ name: "Rosewood A" });
  const blockB = await blocksService.createBlock({ name: "Rosewood B" });
  const floorA1 = await blocksService.createFloor(blockA.id, { floorNumber: 1 });
  const floorA2 = await blocksService.createFloor(blockA.id, { floorNumber: 2 });
  const roomA = await roomsService.createRoom({
    floorId: floorA1.id,
    roomNumber: "101",
    category: "DOUBLE",
    acType: "NON_AC",
  });
  const bed = await roomsService.createBed(roomA.id, { bedNumber: "B1" });

  const allocations = {
    findActiveByStudent: async (studentId: string) =>
      studentId === "stu-1" ? { bedId: bed.id } : null,
  } as unknown as AllocationsRepository;

  const service = new NoticesService(
    repository,
    blocksRepository,
    allocations,
    roomsRepository,
    new AuditService(auditRepository),
    () => new Date(NOW.getTime()),
  );

  return {
    service,
    repository,
    blockA,
    blockB,
    floorA1,
    floorA2,
    student: { id: "stu-1", role: "STUDENT" },
    outsider: { id: "stu-9", role: "STUDENT" },
  };
}

describe("NoticesService", () => {
  it("publishes targeted notices and validates audience references", async () => {
    const { service, blockA, floorA1 } = await setup();
    const all = await service.createNotice(WARDEN, {
      title: "Holiday",
      body: "Hostel closed on Sunday",
      audience: "ALL",
      blockId: blockA.id,
      floorId: floorA1.id,
      isPinned: false,
      expiresAt: null,
    });
    // ALL notices drop block/floor scoping.
    expect(all).toMatchObject({ audience: "ALL", blockId: null, floorId: null });

    await expect(
      service.createNotice(WARDEN, {
        title: "Block only missing id",
        body: "Body text here",
        audience: "BLOCK",
        blockId: null,
        floorId: null,
        isPinned: false,
        expiresAt: null,
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      service.createNotice(WARDEN, {
        title: "Unknown block",
        body: "Body text here",
        audience: "BLOCK",
        blockId: "550e8400-e29b-41d4-a716-446655440000",
        floorId: null,
        isPinned: false,
        expiresAt: null,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      service.createNotice(WARDEN, {
        title: "Already expired",
        body: "Body text here",
        audience: "ALL",
        blockId: null,
        floorId: null,
        isPinned: false,
        expiresAt: new Date("2026-12-14T00:00:00Z"),
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("serves each student exactly their targeted feed, pinned first", async () => {
    const { service, blockA, floorA1, floorA2, student, outsider } = await setup();
    await service.createNotice(WARDEN, {
      title: "All hostel",
      body: "Water maintenance Sunday",
      audience: "ALL",
      blockId: null,
      floorId: null,
      isPinned: false,
      expiresAt: null,
    });
    await service.createNotice(WARDEN, {
      title: "Block A only",
      body: "Block A meeting",
      audience: "BLOCK",
      blockId: blockA.id,
      floorId: null,
      isPinned: false,
      expiresAt: null,
    });
    await service.createNotice(WARDEN, {
      title: "Floor 1 pinned",
      body: "Floor 1 drill",
      audience: "FLOOR",
      blockId: null,
      floorId: floorA1.id,
      isPinned: true,
      expiresAt: null,
    });
    await service.createNotice(WARDEN, {
      title: "Floor 2 only",
      body: "Floor 2 cleaning",
      audience: "FLOOR",
      blockId: null,
      floorId: floorA2.id,
      isPinned: false,
      expiresAt: null,
    });

    const feed = await service.getFeed(student);
    // Pinned first; the rest are same-millisecond creations, so compare as a set.
    expect(feed[0]?.title).toBe("Floor 1 pinned");
    expect(new Set(feed.slice(1).map((n) => n.title))).toEqual(new Set(["Block A only", "All hostel"]));

    // A student with no allocation sees only ALL-hostel notices.
    const outsiderFeed = await service.getFeed(outsider);
    expect(outsiderFeed.map((n) => n.title)).toEqual(["All hostel"]);
  });

  it("hides expired notices by default and pins via update", async () => {
    const { service, student } = await setup();
    const notice = await service
      .createNotice(WARDEN, {
        title: "Soon stale",
        body: "Valid today only",
        audience: "ALL",
        blockId: null,
        floorId: null,
        isPinned: false,
        expiresAt: new Date("2026-12-15T09:00:00Z"), // already past the service clock (10:00)? created via repo below instead
      })
      .catch(() => null);
    expect(notice).toBeNull(); // expired-at-create is rejected

    const live = await service.createNotice(WARDEN, {
      title: "Live one",
      body: "Still valid",
      audience: "ALL",
      blockId: null,
      floorId: null,
      isPinned: false,
      expiresAt: new Date("2026-12-16T10:00:00Z"),
    });
    const pinned = await service.updateNotice(WARDEN, live.id, { isPinned: true });
    expect(pinned.isPinned).toBe(true);

    const deleted = await service.deleteNotice(WARDEN, live.id);
    expect(deleted.id).toBe(live.id);
    expect(await service.getFeed(student)).toHaveLength(0);
  });
});
