import supertest from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { CacheService } from "../../cache/cache.service.js";
import { MemoryKeyValueStore } from "../../cache/redis-client.js";
import { createApp } from "../../app.js";
import { auditLogger } from "../audit/audit.middleware.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { createAuditRouter } from "../audit/audit.routes.js";
import { AuditService } from "../audit/audit.service.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { createBlocksRouter, createFloorsRouter } from "../blocks/blocks.routes.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { createBedsRouter, createRoomsRouter } from "../rooms/rooms.routes.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { createUsersRouter } from "../users/users.routes.js";
import { UsersService } from "../users/users.service.js";
import { InMemoryAllocationsRepository } from "./allocations.repository.js";
import { createAllocationsRouter } from "./allocations.routes.js";
import { AllocationsService } from "./allocations.service.js";
import { InMemoryOccupancyRepository } from "../occupancy/occupancy.repository.js";
import { createOccupancyRouter } from "../occupancy/occupancy.routes.js";
import { OccupancyService } from "../occupancy/occupancy.service.js";
import { InMemoryRoomSwapsRepository } from "../room-swaps/room-swaps.repository.js";
import { createRoomSwapsRouter } from "../room-swaps/room-swaps.routes.js";
import { RoomSwapsService } from "../room-swaps/room-swaps.service.js";
import { InMemoryWaitlistRepository } from "../waitlist/waitlist.repository.js";
import { createWaitlistRouter } from "../waitlist/waitlist.routes.js";
import { WaitlistService } from "../waitlist/waitlist.service.js";

const SECRET = "rooms-integration-secret-at-least-32ch";
const PASSWORD = "Str0ng!Pass99";

interface Session {
  userId: string;
  accessToken: string;
}

/**
 * End-to-end Phase 2A lifecycle over HTTP: inventory build-up → allocation →
 * double-booking rejection → waitlist join → automatic promotion on vacate →
 * mutual and vacant room swaps → occupancy reads → audit trail. The `it`
 * blocks are sequential steps of one scenario, mirroring the auth
 * integration suite's style.
 */
describe("rooms lifecycle integration", () => {
  let request: ReturnType<typeof supertest>;
  let admin: Session;
  let warden: Session;
  const students = new Map<string, Session>();
  let doubleBed1: string;
  let doubleBed2: string;
  let singleBed: string;
  let spareBed: string;
  let firstAllocationId: string;

  const auth = (session: Session) => ({ Authorization: `Bearer ${session.accessToken}` });

  async function login(email: string): Promise<Session> {
    const res = await request
      .post("/api/v1/auth/login")
      .send({ email, password: PASSWORD })
      .expect(200);
    return {
      userId: res.body.data.user.id as string,
      accessToken: res.body.data.tokens.accessToken as string,
    };
  }

  async function activeAllocationFor(studentId: string): Promise<{ id: string; bedId: string }> {
    const res = await request
      .get(`/api/v1/allocations?studentId=${studentId}&status=ACTIVE`)
      .set(auth(warden))
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    return res.body.data[0] as { id: string; bedId: string };
  }

  beforeAll(async () => {
    const sharedUsers = new Map<string, UserRecord>();
    const authRepository = new InMemoryAuthRepository(sharedUsers);
    const usersRepository = new InMemoryUsersRepository(sharedUsers);
    const authService = new AuthService(authRepository, {
      jwtSecret: SECRET,
      accessExpiresIn: "15m",
      refreshExpiresInDays: 30,
    });
    const authenticateMiddleware = authenticate(SECRET, authRepository);
    const auditService = new AuditService(new InMemoryAuditRepository());
    const blocksRepository = new InMemoryBlocksRepository();
    const blocksService = new BlocksService(blocksRepository);
    const roomsRepository = new InMemoryRoomsRepository();
    const roomsService = new RoomsService(roomsRepository, blocksRepository);
    const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
    const waitlistService = new WaitlistService(
      new InMemoryWaitlistRepository(),
      allocationsRepository,
      roomsRepository,
      usersRepository,
      auditService,
    );
    const allocationsService = new AllocationsService(
      allocationsRepository,
      roomsRepository,
      usersRepository,
      auditService,
      {
        onBedVacated: (bedId, actorId) =>
          waitlistService.promoteForVacatedBed(bedId, actorId).then(() => undefined),
      },
    );
    const roomSwapsService = new RoomSwapsService(
      new InMemoryRoomSwapsRepository(),
      allocationsRepository,
      roomsRepository,
      auditService,
    );
    const occupancyService = new OccupancyService(
      new InMemoryOccupancyRepository(blocksRepository, roomsRepository, allocationsRepository),
      new CacheService(new MemoryKeyValueStore()),
    );

    for (const [fullName, email, role] of [
      ["Root Admin", "admin@example.com", "ADMIN"],
      ["Wanda Warden", "warden@example.com", "WARDEN"],
    ] as const) {
      await usersRepository.createUser({
        fullName,
        email,
        passwordHash: hashPassword(PASSWORD),
        phone: null,
        gender: "OTHER",
        role,
      });
    }

    const app = createApp({
      auditMiddleware: auditLogger(auditService),
      auditRouter: createAuditRouter(auditService, authenticateMiddleware),
      authRouter: createAuthRouter(authService, authenticateMiddleware),
      usersRouter: createUsersRouter(new UsersService(usersRepository), authenticateMiddleware),
      blocksRouter: createBlocksRouter(blocksService, authenticateMiddleware),
      floorsRouter: createFloorsRouter(blocksService, authenticateMiddleware),
      roomsRouter: createRoomsRouter(roomsService, authenticateMiddleware),
      bedsRouter: createBedsRouter(roomsService, authenticateMiddleware),
      allocationsRouter: createAllocationsRouter(allocationsService, authenticateMiddleware),
      waitlistRouter: createWaitlistRouter(waitlistService, authenticateMiddleware),
      roomSwapsRouter: createRoomSwapsRouter(roomSwapsService, authenticateMiddleware),
      occupancyRouter: createOccupancyRouter(occupancyService, authenticateMiddleware),
    });
    request = supertest(app);
  });

  it("builds inventory: block, floor, rooms and beds", async () => {
    admin = await login("admin@example.com");
    warden = await login("warden@example.com");

    const block = await request
      .post("/api/v1/blocks")
      .set(auth(admin))
      .send({ name: "Rosewood A" })
      .expect(201);
    const blockId = block.body.data.id as string;

    const floor = await request
      .post(`/api/v1/blocks/${blockId}/floors`)
      .set(auth(admin))
      .send({ floorNumber: 1, name: "First floor" })
      .expect(201);
    const floorId = floor.body.data.id as string;

    async function makeRoom(roomNumber: string, category: string, acType: string, beds: string[]) {
      const room = await request
        .post("/api/v1/rooms")
        .set(auth(warden))
        .send({ floorId, roomNumber, category, acType })
        .expect(201);
      const roomId = room.body.data.id as string;
      const bedIds: string[] = [];
      for (const bedNumber of beds) {
        const bed = await request
          .post(`/api/v1/rooms/${roomId}/beds`)
          .set(auth(warden))
          .send({ bedNumber, assetTag: `ASSET-${roomNumber}-${bedNumber}` })
          .expect(201);
        bedIds.push(bed.body.data.id as string);
      }
      return bedIds;
    }

    const doubleBeds = await makeRoom("101", "DOUBLE", "NON_AC", ["B1", "B2"]);
    doubleBed1 = doubleBeds[0] ?? "";
    doubleBed2 = doubleBeds[1] ?? "";
    singleBed = (await makeRoom("102", "SINGLE", "AC", ["B1"]))[0] ?? "";
    spareBed = (await makeRoom("103", "SINGLE", "NON_AC", ["B1"]))[0] ?? "";
    expect(doubleBed1).toBeTruthy();
  });

  it("registers four students through the public API", async () => {
    for (const name of ["stu1", "stu2", "stu3", "stu4"]) {
      const res = await request
        .post("/api/v1/auth/register")
        .send({ fullName: `Student ${name}`, email: `${name}@example.com`, password: PASSWORD })
        .expect(201);
      students.set(name, {
        userId: res.body.data.user.id as string,
        accessToken: (res.body.data.tokens.accessToken as string) ?? "",
      });
    }
    expect(students.size).toBe(4);
  });

  it("allocates a bed and rejects double-booking (bed and student)", async () => {
    const stu1 = students.get("stu1")!;
    const assigned = await request
      .post("/api/v1/allocations")
      .set(auth(warden))
      .send({ studentId: stu1.userId, bedId: doubleBed1 })
      .expect(201);
    firstAllocationId = assigned.body.data.id as string;
    expect(assigned.body.data.status).toBe("ACTIVE");

    const bed = await request.get(`/api/v1/beds/${doubleBed1}`).set(auth(warden)).expect(200);
    expect(bed.body.data.status).toBe("OCCUPIED");

    const stu2 = students.get("stu2")!;
    await request
      .post("/api/v1/allocations")
      .set(auth(warden))
      .send({ studentId: stu2.userId, bedId: doubleBed1 })
      .expect(409);
    await request
      .post("/api/v1/allocations")
      .set(auth(warden))
      .send({ studentId: stu1.userId, bedId: doubleBed2 })
      .expect(409);

    // Students cannot allocate beds themselves.
    await request
      .post("/api/v1/allocations")
      .set(auth(stu2))
      .send({ studentId: stu2.userId, bedId: doubleBed2 })
      .expect(403);
    await request.get("/api/v1/allocations").expect(401);
  });

  it("queues students on the waitlist with FIFO positions", async () => {
    const stu2 = students.get("stu2")!;
    const stu3 = students.get("stu3")!;
    const stu4 = students.get("stu4")!;

    const first = await request
      .post("/api/v1/waitlist")
      .set(auth(stu2))
      .send({ category: "DOUBLE" })
      .expect(201);
    expect(first.body.data.position).toBe(1);

    const second = await request
      .post("/api/v1/waitlist")
      .set(auth(stu3))
      .send({ category: "DOUBLE", acType: "AC" })
      .expect(201);
    expect(second.body.data.position).toBe(2);

    const single = await request
      .post("/api/v1/waitlist")
      .set(auth(stu4))
      .send({ category: "SINGLE" })
      .expect(201);
    expect(single.body.data.position).toBe(1);

    // Duplicate queue entry is a conflict.
    await request.post("/api/v1/waitlist").set(auth(stu2)).send({ category: "SINGLE" }).expect(409);
  });

  it("auto-promotes the next eligible student when a bed is vacated", async () => {
    await request
      .post(`/api/v1/allocations/${firstAllocationId}/vacate`)
      .set(auth(warden))
      .send({})
      .expect(200);

    const stu2 = students.get("stu2")!;
    const promoted = await activeAllocationFor(stu2.userId);
    expect(promoted.bedId).toBe(doubleBed1);

    const waiting = await request
      .get("/api/v1/waitlist?status=WAITING")
      .set(auth(warden))
      .expect(200);
    const categories = (waiting.body.data as { studentId: string; position: number }[]).map(
      (e) => e.position,
    );
    expect(categories).toContain(1);
    // stu3 waited for AC DOUBLE; the vacated bed is NON_AC so stu2 (any) won.
    const stu3Remaining = (waiting.body.data as { studentId: string }[]).some(
      (e) => e.studentId === students.get("stu3")!.userId,
    );
    expect(stu3Remaining).toBe(true);
  });

  it("runs a mutual room swap: submit → partner accept → warden approve", async () => {
    const stu2 = students.get("stu2")!;
    const stu3 = students.get("stu3")!;

    // stu3 is still queued (duplicate join is a 409), then house him in the AC single.
    await request
      .post(`/api/v1/waitlist`)
      .set(auth(warden))
      .send({ studentId: stu3.userId, category: "SINGLE" })
      .expect(409);
    const stu3Alloc = await request
      .post("/api/v1/allocations")
      .set(auth(warden))
      .send({ studentId: stu3.userId, bedId: singleBed })
      .expect(201);
    expect(stu3Alloc.body.data.status).toBe("ACTIVE");

    const submitted = await request
      .post("/api/v1/room-swaps")
      .set(auth(stu2))
      .send({ type: "MUTUAL", partnerId: stu3.userId, reason: "Prefer AC single" })
      .expect(201);
    const swapId = submitted.body.data.id as string;
    expect(submitted.body.data.targetBedId).toBe(singleBed);

    // Warden cannot approve before partner acceptance.
    await request
      .post(`/api/v1/room-swaps/${swapId}/approve`)
      .set(auth(warden))
      .send({})
      .expect(409);

    const accepted = await request
      .post(`/api/v1/room-swaps/${swapId}/accept`)
      .set(auth(stu3))
      .send({})
      .expect(200);
    expect(accepted.body.data.status).toBe("ACCEPTED");

    const approved = await request
      .post(`/api/v1/room-swaps/${swapId}/approve`)
      .set(auth(warden))
      .send({})
      .expect(200);
    expect(approved.body.data.status).toBe("APPROVED");

    // Beds exchanged atomically.
    expect((await activeAllocationFor(stu2.userId)).bedId).toBe(singleBed);
    expect((await activeAllocationFor(stu3.userId)).bedId).toBe(doubleBed1);
  });

  it("runs a vacant-bed swap and frees the old bed", async () => {
    const stu4 = students.get("stu4")!;
    // stu4 is waitlisted for SINGLE; house him in doubleBed2 first.
    await request
      .post("/api/v1/allocations")
      .set(auth(warden))
      .send({ studentId: stu4.userId, bedId: doubleBed2 })
      .expect(201);

    const submitted = await request
      .post("/api/v1/room-swaps")
      .set(auth(stu4))
      .send({ type: "VACANT", targetBedId: spareBed })
      .expect(201);
    const swapId = submitted.body.data.id as string;

    await request
      .post(`/api/v1/room-swaps/${swapId}/approve`)
      .set(auth(warden))
      .send({})
      .expect(200);
    expect((await activeAllocationFor(stu4.userId)).bedId).toBe(spareBed);

    const oldBed = await request.get(`/api/v1/beds/${doubleBed2}`).set(auth(warden)).expect(200);
    expect(oldBed.body.data.status).toBe("VACANT");
  });

  it("rejects a swap whose target bed is no longer vacant, leaving allocations intact", async () => {
    const stu2 = students.get("stu2")!; // currently on singleBed after the mutual swap
    const submitted = await request
      .post("/api/v1/room-swaps")
      .set(auth(stu2))
      .send({ type: "VACANT", targetBedId: doubleBed2 })
      .expect(201);
    const swapId = submitted.body.data.id as string;

    // Someone else takes the target bed meanwhile.
    const stu1 = students.get("stu1")!;
    await request
      .post("/api/v1/allocations")
      .set(auth(warden))
      .send({ studentId: stu1.userId, bedId: doubleBed2 })
      .expect(201);

    await request
      .post(`/api/v1/room-swaps/${swapId}/approve`)
      .set(auth(warden))
      .send({})
      .expect(409);
    expect((await activeAllocationFor(stu2.userId)).bedId).toBe(singleBed);

    // Warden can still cancel the stale request out via rejection.
    const rejected = await request
      .post(`/api/v1/room-swaps/${swapId}/reject`)
      .set(auth(warden))
      .send({ reason: "Bed no longer vacant" })
      .expect(200);
    expect(rejected.body.data.status).toBe("REJECTED");
  });

  it("serves occupancy summary and heatmap consistent with the lifecycle", async () => {
    const summary = await request
      .get("/api/v1/occupancy/summary?refresh=true")
      .set(auth(warden))
      .expect(200);
    // 4 beds total (2 double + 2 single); all four students housed.
    expect(summary.body.data.totals).toMatchObject({ totalBeds: 4, occupied: 4, vacant: 0 });

    const heatmap = await request
      .get("/api/v1/occupancy/heatmap?refresh=true")
      .set(auth(warden))
      .expect(200);
    expect(heatmap.body.data.blocks).toHaveLength(1);
    const bedStatuses = (
      heatmap.body.data.blocks[0].floors[0].rooms as { beds: { status: string }[] }[]
    ).flatMap((room) => room.beds.map((bed) => bed.status));
    expect(bedStatuses).toHaveLength(4);
    expect(bedStatuses.every((s) => s === "OCCUPIED")).toBe(true);

    await request.get("/api/v1/occupancy/heatmap").expect(401);
    const stu1 = students.get("stu1")!;
    await request.get("/api/v1/occupancy/heatmap").set(auth(stu1)).expect(200);
  });

  it("records the lifecycle in the audit trail", async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    const trail = await request.get("/api/v1/audit-logs?limit=100").set(auth(admin)).expect(200);
    const entities = (trail.body.data as { entity: string; action: string }[]).map(
      (entry) => `${entry.action}:${entry.entity}`,
    );
    expect(entities).toContain("CREATE:Allocation");
    expect(entities).toContain("STATUS_CHANGE:Allocation");
    expect(entities).toContain("STATUS_CHANGE:RoomSwapRequest");
  });
});
