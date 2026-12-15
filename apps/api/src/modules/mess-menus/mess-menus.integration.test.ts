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
import { CurfewService } from "../gatepasses/gatepasses.curfew-service.js";
import { InMemoryGatePassesRepository } from "../gatepasses/gatepasses.repository.js";
import { createGatePassesRouter } from "../gatepasses/gatepasses.routes.js";
import { GatePassesService } from "../gatepasses/gatepasses.service.js";
import { InMemoryMealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { createMealOptOutsRouter } from "../meal-opt-outs/meal-opt-outs.routes.js";
import { MealOptOutsService } from "../meal-opt-outs/meal-opt-outs.service.js";
import { InMemoryMealFeedbackRepository } from "../mess-feedback/mess-feedback.repository.js";
import { createMealFeedbackRouter } from "../mess-feedback/mess-feedback.routes.js";
import { MealFeedbackService } from "../mess-feedback/mess-feedback.service.js";
import { InMemoryMessHeadcountRepository } from "../mess-headcount/mess-headcount.repository.js";
import { createMessHeadcountRouter } from "../mess-headcount/mess-headcount.routes.js";
import { MessHeadcountService } from "../mess-headcount/mess-headcount.service.js";
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { createBedsRouter, createRoomsRouter } from "../rooms/rooms.routes.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { createUsersRouter } from "../users/users.routes.js";
import { UsersService } from "../users/users.service.js";
import { InMemoryMessMenusRepository } from "./mess-menus.repository.js";
import { createMessMenusRouter } from "./mess-menus.routes.js";
import { MessMenusService } from "./mess-menus.service.js";

const SECRET = "mess-integration-secret-at-least-32ch";
const PASSWORD = "Str0ng!Pass99";

interface Session {
  userId: string;
  accessToken: string;
}

/**
 * End-to-end Phase 3A lifecycle over HTTP with a controllable clock:
 * menu scheduling → weekly resolution with special-date override →
 * resident allocations → opt-outs (cutoff + duplicate rules) → rebate
 * math → approved gate-pass leave → headcount accuracy → meal feedback
 * aggregation. Sequential `it` steps sharing one app instance.
 */
describe("mess lifecycle integration", () => {
  let request: ReturnType<typeof supertest>;
  let warden: Session;
  let manager: Session;
  const students = new Map<string, Session>();
  let nowRef = new Date("2026-12-15T08:00:00.000Z");
  const now = () => new Date(nowRef.getTime());
  const auth = (s: Session) => ({ Authorization: `Bearer ${s.accessToken}` });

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
    const blocksService = new BlocksService(blocksRepository);
    const roomsRepository = new InMemoryRoomsRepository();
    const roomsService = new RoomsService(roomsRepository, blocksRepository);
    const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
    const allocationsService = new AllocationsService(
      allocationsRepository,
      roomsRepository,
      usersRepository,
      auditService,
    );
    const gatePassesRepository = new InMemoryGatePassesRepository();
    const gatePassesService = new GatePassesService(
      gatePassesRepository,
      usersRepository,
      auditService,
      now,
      SECRET,
      { allocations: allocationsRepository, rooms: roomsRepository },
    );
    const menusRepository = new InMemoryMessMenusRepository();
    const menusService = new MessMenusService(menusRepository, auditService);
    const optOutsRepository = new InMemoryMealOptOutsRepository();
    const optOutsService = new MealOptOutsService(
      optOutsRepository,
      usersRepository,
      auditService,
      now,
    );
    const headcountService = new MessHeadcountService(
      new InMemoryMessHeadcountRepository(
        allocationsRepository,
        gatePassesRepository,
        optOutsRepository,
        menusRepository,
      ),
      now,
    );
    const feedbackService = new MealFeedbackService(
      new InMemoryMealFeedbackRepository(),
      usersRepository,
      auditService,
      now,
    );

    for (const [fullName, email, role] of [
      ["Root Admin", "admin@example.com", "ADMIN"],
      ["Wanda Warden", "warden@example.com", "WARDEN"],
      ["Manny Manager", "manager@example.com", "MESS_MANAGER"],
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
      gatePassesRouter: createGatePassesRouter(
        gatePassesService,
        authenticateMiddleware,
        new CurfewService(gatePassesRepository, now),
      ),
      messMenusRouter: createMessMenusRouter(menusService, authenticateMiddleware),
      mealOptOutsRouter: createMealOptOutsRouter(optOutsService, authenticateMiddleware),
      messHeadcountRouter: createMessHeadcountRouter(headcountService, authenticateMiddleware),
      messFeedbackRouter: createMealFeedbackRouter(feedbackService, authenticateMiddleware),
    });
    request = supertest(app);

    warden = await login("warden@example.com");
    manager = await login("manager@example.com");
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

  it("schedules weekly menus with a special-date override", async () => {
    // Sunday (dayOfWeek 0) weekly entries.
    await request
      .post("/api/v1/mess-menus")
      .set(auth(manager))
      .send({ dayOfWeek: 0, mealType: "BREAKFAST", items: "Sunday breakfast" })
      .expect(201);
    await request
      .post("/api/v1/mess-menus")
      .set(auth(manager))
      .send({ dayOfWeek: 0, mealType: "LUNCH", items: "Weekly Sunday lunch" })
      .expect(201);
    // Special-date override for Sunday 2026-12-20 lunch.
    await request
      .post("/api/v1/mess-menus")
      .set(auth(manager))
      .send({ specialDate: "2026-12-20", mealType: "LUNCH", items: "Festive lunch" })
      .expect(201);
    // Overlapping weekly entry for the same slot → 409.
    await request
      .post("/api/v1/mess-menus")
      .set(auth(manager))
      .send({ dayOfWeek: 0, mealType: "BREAKFAST", items: "Duplicate" })
      .expect(409);

    const sunday = await request
      .get("/api/v1/mess-menus/day?date=2026-12-20")
      .set(auth(students.get("stu1")!))
      .expect(200);
    const byMeal = Object.fromEntries(
      (sunday.body.data.meals as { mealType: string; items: string | null }[]).map((m) => [
        m.mealType,
        m.items,
      ]),
    );
    expect(byMeal["BREAKFAST"]).toBe("Sunday breakfast");
    expect(byMeal["LUNCH"]).toBe("Festive lunch");

    const week = await request
      .get("/api/v1/mess-menus/weekly?weekStart=2026-12-14")
      .set(auth(manager))
      .expect(200);
    expect(week.body.data).toHaveLength(7);
    expect(week.body.data[6].date).toBe("2026-12-20");

    // Students cannot manage menus.
    await request
      .post("/api/v1/mess-menus")
      .set(auth(students.get("stu1")!))
      .send({ dayOfWeek: 1, mealType: "DINNER", items: "Sneaky" })
      .expect(403);
  });

  it("houses three residents so headcount has a base", async () => {
    const block = await request
      .post("/api/v1/blocks")
      .set(auth(warden))
      .send({ name: "Rosewood" })
      .expect(201);
    const blockId = block.body.data.id as string;
    const floor = await request
      .post(`/api/v1/blocks/${blockId}/floors`)
      .set(auth(warden))
      .send({ floorNumber: 1 })
      .expect(201);
    const room = await request
      .post("/api/v1/rooms")
      .set(auth(warden))
      .send({
        floorId: floor.body.data.id,
        roomNumber: "101",
        category: "TRIPLE",
        acType: "NON_AC",
      })
      .expect(201);
    const roomId = room.body.data.id as string;
    const bedIds: string[] = [];
    for (const bedNumber of ["B1", "B2", "B3"]) {
      const bed = await request
        .post(`/api/v1/rooms/${roomId}/beds`)
        .set(auth(warden))
        .send({ bedNumber })
        .expect(201);
      bedIds.push(bed.body.data.id as string);
    }
    const names = ["stu1", "stu2", "stu3"];
    for (let i = 0; i < names.length; i += 1) {
      await request
        .post("/api/v1/allocations")
        .set(auth(warden))
        .send({ studentId: students.get(names[i]!)!.userId, bedId: bedIds[i] })
        .expect(201);
    }
  });

  it("opts a student out of lunch+dinner and computes the rebate", async () => {
    const stu1 = students.get("stu1")!;
    await request
      .post("/api/v1/meal-opt-outs")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "LUNCH", reason: "Home trip" })
      .expect(201);
    await request
      .post("/api/v1/meal-opt-outs")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "DINNER" })
      .expect(201);
    // Duplicate cut → 409.
    await request
      .post("/api/v1/meal-opt-outs")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "LUNCH" })
      .expect(409);

    const summary = await request
      .get("/api/v1/meal-opt-outs/rebate/summary?month=2026-12")
      .set(auth(stu1))
      .expect(200);
    expect(summary.body.data.totalRebateMinor).toBe(12000);
    expect(summary.body.data.countByMeal).toMatchObject({ LUNCH: 1, DINNER: 1 });

    const preview = await request
      .post("/api/v1/meal-opt-outs/rebate/preview")
      .set(auth(stu1))
      .send({ date: "2026-12-21", mealTypes: ["BREAKFAST", "SNACKS"] })
      .expect(200);
    expect(preview.body.data.totalRebateMinor).toBe(6500);
  });

  it("approves a gate-pass leave covering Sunday for stu3", async () => {
    const stu3 = students.get("stu3")!;
    const created = await request
      .post("/api/v1/gate-passes")
      .set(auth(stu3))
      .send({
        type: "OVERNIGHT",
        reason: "Family visit",
        exitAt: "2026-12-19T18:00:00.000Z",
        expectedReturnAt: "2026-12-21T09:00:00.000Z",
      })
      .expect(201);
    await request
      .post(`/api/v1/gate-passes/${created.body.data.id}/approve`)
      .set(auth(warden))
      .send({ remarks: "Enjoy" })
      .expect(200);
  });

  it("enforces opt-out cutoffs on create and cancel", async () => {
    const stu1 = students.get("stu1")!;
    const stu2 = students.get("stu2")!;
    // 01:00 on the 20th is past the lunch deadline (00:30).
    nowRef = new Date("2026-12-20T01:00:00.000Z");
    await request
      .post("/api/v1/meal-opt-outs")
      .set(auth(stu2))
      .send({ date: "2026-12-20", mealType: "LUNCH" })
      .expect(422);

    // 08:00 on the 20th is past the dinner deadline (07:30): cancellation closed.
    nowRef = new Date("2026-12-20T08:00:00.000Z");
    const mine = await request
      .get("/api/v1/meal-opt-outs?from=2026-12-20&to=2026-12-20")
      .set(auth(stu1))
      .expect(200);
    const dinnerCut = (mine.body.data as { id: string; mealType: string }[]).find(
      (o) => o.mealType === "DINNER",
    );
    await request.delete(`/api/v1/meal-opt-outs/${dinnerCut!.id}`).set(auth(stu1)).expect(422);
  });

  it("forecasts headcount accurately: residents − leave − opt-outs", async () => {
    const forecast = await request
      .get("/api/v1/mess-headcount?date=2026-12-20")
      .set(auth(manager))
      .expect(200);
    expect(forecast.body.data.activeResidents).toBe(3);
    expect(forecast.body.data.onLeaveCount).toBe(1);
    const byMeal = Object.fromEntries(
      (
        forecast.body.data.meals as {
          mealType: string;
          expectedCount: number;
          menuItems: string | null;
        }[]
      ).map((m) => [m.mealType, m]),
    );
    // Breakfast: 3 − 1 leave − 0 opt-outs = 2. Lunch/Dinner: 3 − 1 − 1 (stu1 cut) = 1.
    expect(byMeal["BREAKFAST"]?.expectedCount).toBe(2);
    expect(byMeal["LUNCH"]).toMatchObject({ expectedCount: 1, menuItems: "Festive lunch" });
    expect(byMeal["DINNER"]?.expectedCount).toBe(1);

    // Students cannot read headcounts.
    await request
      .get("/api/v1/mess-headcount?date=2026-12-20")
      .set(auth(students.get("stu1")!))
      .expect(403);
  });

  it("collects meal ratings and aggregates them", async () => {
    nowRef = new Date("2026-12-20T20:00:00.000Z");
    const stu1 = students.get("stu1")!;
    const stu2 = students.get("stu2")!;
    await request
      .post("/api/v1/mess-feedback")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "LUNCH", rating: 5, comment: "Festive was great" })
      .expect(201);
    await request
      .post("/api/v1/mess-feedback")
      .set(auth(stu2))
      .send({ date: "2026-12-20", mealType: "LUNCH", rating: 3 })
      .expect(201);
    // Duplicate rating for the same meal → 409.
    await request
      .post("/api/v1/mess-feedback")
      .set(auth(stu1))
      .send({ date: "2026-12-20", mealType: "LUNCH", rating: 1 })
      .expect(409);
    // Future meal rating → 422.
    await request
      .post("/api/v1/mess-feedback")
      .set(auth(stu1))
      .send({ date: "2026-12-21", mealType: "LUNCH", rating: 5 })
      .expect(422);

    const summary = await request
      .get("/api/v1/mess-feedback/summary?from=2026-12-20&to=2026-12-20")
      .set(auth(manager))
      .expect(200);
    expect(summary.body.data.overall).toEqual({ count: 2, averageRating: 4 });
    expect(summary.body.data.byMeal.LUNCH).toMatchObject({ count: 2, averageRating: 4 });
    expect(summary.body.data.byMeal.LUNCH.distribution).toMatchObject({ "5": 1, "3": 1 });
  });
});
