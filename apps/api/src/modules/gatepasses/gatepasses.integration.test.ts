import supertest from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { InMemoryAllocationsRepository } from "../allocations/allocations.repository.js";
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
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { createUsersRouter } from "../users/users.routes.js";
import { UsersService } from "../users/users.service.js";
import { CurfewService } from "./gatepasses.curfew-service.js";
import { InMemoryGatePassesRepository } from "./gatepasses.repository.js";
import { createGatePassesRouter } from "./gatepasses.routes.js";
import { GatePassesService } from "./gatepasses.service.js";

const SECRET = "gatepass-integration-secret-32chars!";
const PASSWORD = "Str0ng!Pass99";

interface Session {
  userId: string;
  accessToken: string;
}

/**
 * End-to-end gate-pass lifecycle over HTTP with a controllable clock:
 * apply → overlap rejection → warden reject/approve → QR issue → security
 * preview → check-out (exact timestamp) → overdue alert → late check-in →
 * curfew late-return flag → audit trail. Sequential `it` steps, mirroring
 * the auth/rooms integration suites.
 */
describe("gate pass lifecycle integration", () => {
  let request: ReturnType<typeof supertest>;
  let admin: Session;
  let warden: Session;
  let security: Session;
  let student: Session;
  let otherStudent: Session;
  let passId: string;
  let qrToken: string;
  let nowRef = new Date("2026-12-19T08:00:00.000Z");

  const auth = (s: Session) => ({ Authorization: `Bearer ${s.accessToken}` });
  const EXIT = "2026-12-20T09:00:00.000Z";
  const RETURN = "2026-12-20T17:00:00.000Z";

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
    const gatePassesRepository = new InMemoryGatePassesRepository();
    const roomsRepository = new InMemoryRoomsRepository();
    const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
    const now = () => new Date(nowRef.getTime());
    const gatePassesService = new GatePassesService(
      gatePassesRepository,
      usersRepository,
      auditService,
      now,
      SECRET,
      { allocations: allocationsRepository, rooms: roomsRepository },
    );
    const curfewService = new CurfewService(gatePassesRepository, now);

    for (const [fullName, email, role] of [
      ["Root Admin", "admin@example.com", "ADMIN"],
      ["Wanda Warden", "warden@example.com", "WARDEN"],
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
      gatePassesRouter: createGatePassesRouter(
        gatePassesService,
        authenticateMiddleware,
        curfewService,
      ),
    });
    request = supertest(app);

    admin = await login("admin@example.com");
    warden = await login("warden@example.com");
    security = await login("security@example.com");

    const registered = await request
      .post("/api/v1/auth/register")
      .send({ fullName: "Stu Dent", email: "stu@example.com", password: PASSWORD })
      .expect(201);
    student = {
      userId: registered.body.data.user.id as string,
      accessToken: registered.body.data.tokens.accessToken as string,
    };
    const registered2 = await request
      .post("/api/v1/auth/register")
      .send({ fullName: "Olive Other", email: "olive@example.com", password: PASSWORD })
      .expect(201);
    otherStudent = {
      userId: registered2.body.data.user.id as string,
      accessToken: registered2.body.data.tokens.accessToken as string,
    };
  });

  it("applies for a day outing and rejects overlapping and invalid windows", async () => {
    const created = await request
      .post("/api/v1/gate-passes")
      .set(auth(student))
      .send({
        type: "DAY_OUTING",
        reason: "City errand",
        destination: "Market",
        exitAt: EXIT,
        expectedReturnAt: RETURN,
      })
      .expect(201);
    passId = created.body.data.id as string;
    expect(created.body.data.status).toBe("PENDING");

    // Overlapping active pass → 409.
    await request
      .post("/api/v1/gate-passes")
      .set(auth(student))
      .send({
        type: "DAY_OUTING",
        reason: "Overlapping errand",
        exitAt: "2026-12-20T12:00:00.000Z",
        expectedReturnAt: "2026-12-20T14:00:00.000Z",
      })
      .expect(409);

    // Overnight rules: same-day return is invalid → 422.
    await request
      .post("/api/v1/gate-passes")
      .set(auth(student))
      .send({
        type: "OVERNIGHT",
        reason: "Bad window",
        exitAt: "2026-12-21T18:00:00.000Z",
        expectedReturnAt: "2026-12-21T23:00:00.000Z",
      })
      .expect(422);

    // Anonymous apply → 401.
    await request
      .post("/api/v1/gate-passes")
      .send({ type: "DAY_OUTING", reason: "Nope", exitAt: EXIT, expectedReturnAt: RETURN })
      .expect(401);
  });

  it("lets the warden reject a second student's pass with a reason", async () => {
    const created = await request
      .post("/api/v1/gate-passes")
      .set(auth(otherStudent))
      .send({
        type: "OVERNIGHT",
        reason: "Concert",
        exitAt: "2026-12-20T18:00:00.000Z",
        expectedReturnAt: "2026-12-21T08:00:00.000Z",
      })
      .expect(201);
    const otherPassId = created.body.data.id as string;

    const rejected = await request
      .post(`/api/v1/gate-passes/${otherPassId}/reject`)
      .set(auth(warden))
      .send({ reason: "Exam week" })
      .expect(200);
    expect(rejected.body.data.status).toBe("REJECTED");
    expect(rejected.body.data.rejectionReason).toBe("Exam week");

    // The student sees the rejection in their history.
    const history = await request.get("/api/v1/gate-passes").set(auth(otherStudent)).expect(200);
    expect(history.body.data[0].status).toBe("REJECTED");
  });

  it("approves the student's pass with remarks (students cannot self-approve)", async () => {
    await request
      .post(`/api/v1/gate-passes/${passId}/approve`)
      .set(auth(student))
      .send({ remarks: "Please" })
      .expect(403);

    const approved = await request
      .post(`/api/v1/gate-passes/${passId}/approve`)
      .set(auth(warden))
      .send({ remarks: "Back by 6pm" })
      .expect(200);
    expect(approved.body.data.status).toBe("APPROVED");
    expect(approved.body.data.approvedById).toBe(warden.userId);
    expect(approved.body.data.approvalRemarks).toBe("Back by 6pm");

    // Double approval is a conflict.
    await request
      .post(`/api/v1/gate-passes/${passId}/approve`)
      .set(auth(warden))
      .send({})
      .expect(409);
  });

  it("issues a signed QR token and rejects tampered tokens at security", async () => {
    const issued = await request
      .get(`/api/v1/gate-passes/${passId}/qr`)
      .set(auth(student))
      .expect(200);
    qrToken = issued.body.data.qrToken as string;
    expect(qrToken.split(".")).toHaveLength(2);

    const preview = await request
      .post("/api/v1/gate-passes/verify/preview")
      .set(auth(security))
      .send({ token: qrToken })
      .expect(200);
    expect(preview.body.data.direction).toBe("CHECKOUT");
    expect(preview.body.data.student.fullName).toBe("Stu Dent");

    await request
      .post("/api/v1/gate-passes/verify/preview")
      .set(auth(security))
      .send({ token: `${qrToken}tampered` })
      .expect(422);

    // Students lack the verify permission.
    await request
      .post("/api/v1/gate-passes/verify/preview")
      .set(auth(student))
      .send({ token: qrToken })
      .expect(403);
  });

  it("records security check-out with the exact timestamp", async () => {
    nowRef = new Date("2026-12-20T09:07:30.000Z");
    const checkedOut = await request
      .post("/api/v1/gate-passes/verify/checkout")
      .set(auth(security))
      .send({ token: qrToken })
      .expect(200);
    expect(checkedOut.body.data.pass.checkedOutAt).toBe("2026-12-20T09:07:30.000Z");
    expect(checkedOut.body.data.pass.checkedOutById).toBe(security.userId);
    expect(checkedOut.body.data.direction).toBe("CHECKIN");

    // Second check-out → 409.
    await request
      .post("/api/v1/gate-passes/verify/checkout")
      .set(auth(security))
      .send({ token: qrToken })
      .expect(409);
  });

  it("flags the student as OUT_OVERDUE once the expected return passes", async () => {
    nowRef = new Date("2026-12-20T19:05:00.000Z"); // 2h05m past expected return
    const alerts = await request.get("/api/v1/gate-passes/alerts").set(auth(warden)).expect(200);
    const mine = (
      alerts.body.data.active as { passId: string; kind: string; overdueMinutes: number }[]
    ).find((a) => a.passId === passId);
    expect(mine).toMatchObject({ kind: "OUT_OVERDUE", overdueMinutes: 125 });
  });

  it("records the late check-in and flags it as a curfew late return", async () => {
    const checkedIn = await request
      .post("/api/v1/gate-passes/verify/checkin")
      .set(auth(security))
      .send({ token: qrToken })
      .expect(200);
    expect(checkedIn.body.data.pass.status).toBe("USED");
    expect(checkedIn.body.data.pass.actualReturnAt).toBe("2026-12-20T19:05:00.000Z");
    expect(checkedIn.body.data.isLate).toBe(true);
    expect(checkedIn.body.data.lateMinutes).toBe(125);
    expect(checkedIn.body.data.direction).toBe("COMPLETED");

    const alerts = await request.get("/api/v1/gate-passes/alerts").set(auth(warden)).expect(200);
    expect(alerts.body.data.active).toHaveLength(0);
    const late = (
      alerts.body.data.lateReturns as { passId: string; kind: string; overdueMinutes: number }[]
    ).find((a) => a.passId === passId);
    expect(late).toMatchObject({ kind: "LATE_RETURN", overdueMinutes: 125 });

    // The student sees only their own alerts.
    const ownAlerts = await request
      .get("/api/v1/gate-passes/alerts")
      .set(auth(student))
      .expect(200);
    expect((ownAlerts.body.data.lateReturns as { passId: string }[]).map((a) => a.passId)).toEqual([
      passId,
    ]);

    // A second check-in is a conflict.
    await request
      .post("/api/v1/gate-passes/verify/checkin")
      .set(auth(security))
      .send({ token: qrToken })
      .expect(409);
  });

  it("records the whole lifecycle in the audit trail", async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    const trail = await request.get("/api/v1/audit-logs?limit=100").set(auth(admin)).expect(200);
    const entries = (
      trail.body.data as { entity: string; action: string; entityId: string }[]
    ).filter((e) => e.entity === "GatePass");
    expect(entries.length).toBeGreaterThanOrEqual(5);
    expect(entries.some((e) => e.action === "CREATE" && e.entityId === passId)).toBe(true);
    expect(entries.some((e) => e.action === "STATUS_CHANGE" && e.entityId === passId)).toBe(true);
    expect(entries.some((e) => e.action === "UPDATE" && e.entityId === passId)).toBe(true);
  });
});
