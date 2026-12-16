import supertest from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { InMemoryAllocationsRepository } from "../allocations/allocations.repository.js";
import { createAllocationsRouter } from "../allocations/allocations.routes.js";
import { AllocationsService } from "../allocations/allocations.service.js";
import { auditLogger } from "../audit/audit.middleware.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { createAuditRouter } from "../audit/audit.routes.js";
import { AuditService } from "../audit/audit.service.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import type { UserRecord } from "../auth/auth.types.js";
import { AuthService } from "../auth/auth.service.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { createBlocksRouter, createFloorsRouter } from "../blocks/blocks.routes.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryMealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { createMealOptOutsRouter } from "../meal-opt-outs/meal-opt-outs.routes.js";
import { MealOptOutsService } from "../meal-opt-outs/meal-opt-outs.service.js";
import { NightRollcallService } from "../night-rollcall/night-rollcall.service.js";
import { InMemoryNightRollcallRepository } from "../night-rollcall/night-rollcall.repository.js";
import { createNightRollcallRouter } from "../night-rollcall/night-rollcall.routes.js";
import { InMemoryNoticesRepository } from "../notices/notices.repository.js";
import { createNoticesRouter } from "../notices/notices.routes.js";
import { NoticesService } from "../notices/notices.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { createBedsRouter, createRoomsRouter } from "../rooms/rooms.routes.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { createUsersRouter } from "../users/users.routes.js";
import { UsersService } from "../users/users.service.js";
import { InMemoryVisitorsRepository } from "../visitors/visitors.repository.js";
import { createVisitorsRouter } from "../visitors/visitors.routes.js";
import { VisitorsService } from "../visitors/visitors.service.js";
import { InMemoryFeePaymentsRepository } from "./fee-payments.repository.js";
import { InMemoryFeeInvoicesRepository } from "./fee-invoices.repository.js";
import { createFeeInvoicesRouter } from "./fee-invoices.routes.js";
import { FeeInvoicesService } from "./fee-invoices.service.js";

const SECRET = "phase3c-integration-secret-32chars!";
const PASSWORD = "Str0ng!Pass99";

interface Session {
  userId: string;
  accessToken: string;
}

/**
 * End-to-end Phase 3C lifecycle over HTTP with a controllable clock:
 * opt-outs → invoice with automatic rebate deduction → late-fine
 * settlement + receipt → visitor check-in/out with ID proof → night
 * roll-call batching + absentee summary → targeted notices.
 */
describe("phase 3C lifecycle integration", () => {
  let request: ReturnType<typeof supertest>;
  let warden: Session;
  let accountant: Session;
  let security: Session;
  const students = new Map<string, Session>();
  let nowRef = new Date("2026-12-15T08:00:00.000Z");
  const now = () => new Date(nowRef.getTime());
  const auth = (s: Session) => ({ Authorization: `Bearer ${s.accessToken}` });
  let floor1Id = "";
  let floor2Id = "";
  let blockId = "";
  let invoiceId = "";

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
    const roomsRepository = new InMemoryRoomsRepository();
    const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
    const optOutsRepository = new InMemoryMealOptOutsRepository();
    const feeInvoicesService = new FeeInvoicesService(
      new InMemoryFeeInvoicesRepository(),
      usersRepository,
      optOutsRepository,
      allocationsRepository,
      auditService,
      now,
      new InMemoryFeePaymentsRepository(),
    );

    for (const [fullName, email, role] of [
      ["Root Admin", "admin@example.com", "ADMIN"],
      ["Wanda Warden", "warden@example.com", "WARDEN"],
      ["Andy Accountant", "accountant@example.com", "ACCOUNTANT"],
      ["Sam Security", "security@example.com", "CARETAKER"],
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
      blocksRouter: createBlocksRouter(new BlocksService(blocksRepository), authenticateMiddleware),
      floorsRouter: createFloorsRouter(new BlocksService(blocksRepository), authenticateMiddleware),
      roomsRouter: createRoomsRouter(
        new RoomsService(roomsRepository, blocksRepository),
        authenticateMiddleware,
      ),
      bedsRouter: createBedsRouter(
        new RoomsService(roomsRepository, blocksRepository),
        authenticateMiddleware,
      ),
      allocationsRouter: createAllocationsRouter(
        new AllocationsService(
          allocationsRepository,
          roomsRepository,
          usersRepository,
          auditService,
        ),
        authenticateMiddleware,
      ),
      mealOptOutsRouter: createMealOptOutsRouter(
        new MealOptOutsService(optOutsRepository, usersRepository, auditService, now),
        authenticateMiddleware,
      ),
      feeInvoicesRouter: createFeeInvoicesRouter(feeInvoicesService, authenticateMiddleware),
      visitorsRouter: createVisitorsRouter(
        new VisitorsService(
          new InMemoryVisitorsRepository(),
          usersRepository,
          usersRepository,
          { allocations: allocationsRepository, rooms: roomsRepository },
          auditService,
          now,
        ),
        authenticateMiddleware,
      ),
      nightRollcallRouter: createNightRollcallRouter(
        new NightRollcallService(
          new InMemoryNightRollcallRepository(),
          allocationsRepository,
          roomsRepository,
          blocksRepository,
          auditService,
        ),
        authenticateMiddleware,
      ),
      noticesRouter: createNoticesRouter(
        new NoticesService(
          new InMemoryNoticesRepository(),
          blocksRepository,
          allocationsRepository,
          roomsRepository,
          auditService,
          now,
        ),
        authenticateMiddleware,
      ),
    });
    request = supertest(app);

    warden = await login("warden@example.com");
    accountant = await login("accountant@example.com");
    security = await login("security@example.com");
    for (const name of ["stu1", "stu2", "stu3"]) {
      const res = await request
        .post("/api/v1/auth/register")
        .send({ fullName: `Student ${name}`, email: `${name}@example.com`, password: PASSWORD })
        .expect(201);
      students.set(name, {
        userId: res.body.data.user.id as string,
        accessToken: res.body.data.tokens.accessToken as string,
      });
    }
  });

  it("houses stu1+stu2 on floor 1 and stu3 on floor 2", async () => {
    const block = await request
      .post("/api/v1/blocks")
      .set(auth(warden))
      .send({ name: "Rosewood" })
      .expect(201);
    blockId = block.body.data.id as string;
    const f1 = await request
      .post(`/api/v1/blocks/${blockId}/floors`)
      .set(auth(warden))
      .send({ floorNumber: 1 })
      .expect(201);
    floor1Id = f1.body.data.id as string;
    const f2 = await request
      .post(`/api/v1/blocks/${blockId}/floors`)
      .set(auth(warden))
      .send({ floorNumber: 2 })
      .expect(201);
    floor2Id = f2.body.data.id as string;

    async function roomWithBeds(floorId: string, roomNumber: string, bedCount: number) {
      const room = await request
        .post("/api/v1/rooms")
        .set(auth(warden))
        .send({ floorId, roomNumber, category: "TRIPLE", acType: "NON_AC" })
        .expect(201);
      const bedIds: string[] = [];
      for (let i = 1; i <= bedCount; i += 1) {
        const bed = await request
          .post(`/api/v1/rooms/${room.body.data.id}/beds`)
          .set(auth(warden))
          .send({ bedNumber: `B${i}` })
          .expect(201);
        bedIds.push(bed.body.data.id as string);
      }
      return bedIds;
    }

    const floor1Beds = await roomWithBeds(floor1Id, "101", 2);
    const floor2Beds = await roomWithBeds(floor2Id, "201", 1);
    const assignments: [string, string][] = [
      ["stu1", floor1Beds[0] ?? ""],
      ["stu2", floor1Beds[1] ?? ""],
      ["stu3", floor2Beds[0] ?? ""],
    ];
    for (const [name, bedId] of assignments) {
      await request
        .post("/api/v1/allocations")
        .set(auth(warden))
        .send({ studentId: students.get(name)!.userId, bedId })
        .expect(201);
    }
  });

  it("deducts stu1's December mess rebates from the generated invoice", async () => {
    const stu1 = students.get("stu1")!;
    await request
      .post("/api/v1/meal-opt-outs")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "LUNCH" })
      .expect(201);
    await request
      .post("/api/v1/meal-opt-outs")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "DINNER" })
      .expect(201);

    const generated = await request
      .post("/api/v1/fee-invoices")
      .set(auth(accountant))
      .send({
        studentId: stu1.userId,
        semester: "2026-Fall",
        months: 1,
        rentMinorPerMonth: 100_000,
        messMinorPerMonth: 20_000,
        rebateMonth: "2026-12",
        dueDate: "2026-12-10",
      })
      .expect(201);
    invoiceId = generated.body.data.id as string;
    // ₹1,000 rent + ₹200 mess − ₹120 rebate (lunch ₹60 + dinner ₹60) = ₹1,080.
    expect(generated.body.data).toMatchObject({
      rentMinor: 100_000,
      messMinor: 20_000,
      rebateMinor: 12_000,
      amountMinor: 108_000,
    });
  });

  it("settles the invoice late with the capped fine and issues a clean receipt", async () => {
    // 10 days overdue: raw fine ₹500, capped at 20% of ₹1,080 = ₹216.
    nowRef = new Date("2026-12-20T10:00:00.000Z");
    await request
      .post(`/api/v1/fee-invoices/${invoiceId}/payments`)
      .set(auth(accountant))
      .send({ amountMinor: 129_601, method: "UPI" })
      .expect(422);

    const settled = await request
      .post(`/api/v1/fee-invoices/${invoiceId}/payments`)
      .set(auth(accountant))
      .send({ amountMinor: 129_600, method: "UPI", reference: "TXN-LATE-1" })
      .expect(201);
    expect(settled.body.data.invoice).toMatchObject({ status: "PAID", lateFineMinor: 21_600 });

    const stu1 = students.get("stu1")!;
    const receipt = await request
      .get(`/api/v1/fee-invoices/${invoiceId}/receipt`)
      .set(auth(stu1))
      .expect(200);
    expect(receipt.body.data).toMatchObject({
      totalMinor: 129_600,
      paidMinor: 129_600,
      balanceMinor: 0,
      status: "PAID",
    });
    expect(receipt.body.data.lines).toEqual([
      { label: "Semester rent", amountMinor: 100_000 },
      { label: "Mess charges", amountMinor: 20_000 },
      { label: "Mess-cut rebate", amountMinor: -12_000 },
      { label: "Late fee", amountMinor: 21_600 },
    ]);
  });

  it("logs a visitor end-to-end with ID proof and host lookup", async () => {
    const stu1 = students.get("stu1")!;
    const created = await request
      .post("/api/v1/visitors")
      .set(auth(stu1))
      .send({ visitorName: "Mom", purpose: "Family visit" })
      .expect(201);
    const visitorId = created.body.data.id as string;

    // Check-in without proof → 422.
    await request
      .post(`/api/v1/visitors/${visitorId}/check-in`)
      .set(auth(security))
      .send({})
      .expect(422);

    const checkedIn = await request
      .post(`/api/v1/visitors/${visitorId}/check-in`)
      .set(auth(security))
      .send({ idProofType: "PASSPORT", idProofNumber: "Z1234567" })
      .expect(200);
    expect(checkedIn.body.data).toMatchObject({
      status: "CHECKED_IN",
      idProofNumberMasked: "••••4567",
    });

    const hosts = await request
      .get("/api/v1/visitors/host-search?q=stu1")
      .set(auth(security))
      .expect(200);
    expect(
      (hosts.body.data as { id: string; roomLabel: string | null }[]).some(
        (h) => h.id === stu1.userId && h.roomLabel?.includes("101"),
      ),
    ).toBe(true);

    nowRef = new Date("2026-12-20T11:30:00.000Z"); // +90 minutes
    const checkedOut = await request
      .post(`/api/v1/visitors/${visitorId}/check-out`)
      .set(auth(security))
      .send({})
      .expect(200);
    expect(checkedOut.body.data).toMatchObject({ status: "CHECKED_OUT", durationMinutes: 90 });
  });

  it("batches the night roll-call and summarizes absentees", async () => {
    const stu1 = students.get("stu1")!;
    await request
      .post("/api/v1/night-rollcall/batch")
      .set(auth(stu1))
      .send({
        date: "2026-12-20",
        floorId: floor1Id,
        entries: [{ studentId: stu1.userId, status: "PRESENT" }],
      })
      .expect(403);

    await request
      .post("/api/v1/night-rollcall/batch")
      .set(auth(warden))
      .send({
        date: "2026-12-20",
        floorId: floor1Id,
        entries: [
          { studentId: stu1.userId, status: "PRESENT" },
          { studentId: students.get("stu2")!.userId, status: "ABSENT" },
        ],
      })
      .expect(201);

    const summary = await request
      .get("/api/v1/night-rollcall/summary?date=2026-12-20")
      .set(auth(warden))
      .expect(200);
    expect(summary.body.data.totals).toMatchObject({
      totalResidents: 3,
      present: 1,
      absent: 1,
      unmarked: 1, // stu3 on floor 2 was not marked
    });
    const floor1 = (
      summary.body.data.floors as { floorId: string; absentStudentIds: string[] }[]
    ).find((f) => f.floorId === floor1Id);
    expect(floor1?.absentStudentIds).toEqual([students.get("stu2")!.userId]);
  });

  it("targets notices to the right students with pinning and expiry", async () => {
    const stu1 = students.get("stu1")!;
    const stu3 = students.get("stu3")!;
    await request
      .post("/api/v1/notices")
      .set(auth(warden))
      .send({
        title: "Hostel closed Sunday",
        body: "No water 9am–12pm",
        audience: "ALL",
        isPinned: true,
      })
      .expect(201);
    await request
      .post("/api/v1/notices")
      .set(auth(warden))
      .send({
        title: "Floor 2 drill",
        body: "Floor 2 fire drill Friday",
        audience: "FLOOR",
        floorId: floor2Id,
      })
      .expect(201);
    await request
      .post("/api/v1/notices")
      .set(auth(warden))
      .send({
        title: "Expiring notice",
        body: "Valid until tonight",
        audience: "ALL",
        expiresAt: "2026-12-20T12:00:00.000Z",
      })
      .expect(201);

    const stu1Feed = await request.get("/api/v1/notices").set(auth(stu1)).expect(200);
    const stu1Titles = (stu1Feed.body.data as { title: string }[]).map((n) => n.title);
    expect(stu1Titles).toContain("Hostel closed Sunday");
    expect(stu1Titles).toContain("Expiring notice");
    expect(stu1Titles).not.toContain("Floor 2 drill");
    // Pinned first.
    expect(stu1Titles[0]).toBe("Hostel closed Sunday");

    const stu3Feed = await request.get("/api/v1/notices").set(auth(stu3)).expect(200);
    expect((stu3Feed.body.data as { title: string }[]).map((n) => n.title)).toContain(
      "Floor 2 drill",
    );

    // After expiry the short-lived notice drops out of the default feed.
    nowRef = new Date("2026-12-21T09:00:00.000Z");
    const laterFeed = await request.get("/api/v1/notices").set(auth(stu1)).expect(200);
    expect((laterFeed.body.data as { title: string }[]).map((n) => n.title)).not.toContain(
      "Expiring notice",
    );
    const withExpired = await request
      .get("/api/v1/notices?includeExpired=true")
      .set(auth(stu1))
      .expect(200);
    expect((withExpired.body.data as { title: string }[]).map((n) => n.title)).toContain(
      "Expiring notice",
    );
  });
});
