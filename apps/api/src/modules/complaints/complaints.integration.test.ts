import supertest from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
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
import { InMemoryRoomsRepository } from "../rooms/rooms.repository.js";
import { createRoomsRouter } from "../rooms/rooms.routes.js";
import { RoomsService } from "../rooms/rooms.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { createUsersRouter } from "../users/users.routes.js";
import { UsersService } from "../users/users.service.js";
import { InMemoryComplaintsRepository } from "./complaints.repository.js";
import { createComplaintsRouter } from "./complaints.routes.js";
import { ComplaintsService } from "./complaints.service.js";

const SECRET = "complaints-integration-secret-32char";
const PASSWORD = "Str0ng!Pass99";

interface Session {
  userId: string;
  accessToken: string;
}

/**
 * End-to-end complaints lifecycle over HTTP with a controllable clock:
 * file URGENT ticket → SLA due stamped → breach detected after deadline →
 * warden assigns technician → technician starts/resolves → student closes
 * → terminal-state enforcement. Sequential steps sharing one app.
 */
describe("complaints lifecycle integration", () => {
  let request: ReturnType<typeof supertest>;
  let warden: Session;
  let tech: Session;
  let student: Session;
  let ticketId: string;
  let blockId: string;
  let roomId: string;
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
    const roomsRepository = new InMemoryRoomsRepository();
    const complaintsService = new ComplaintsService(
      new InMemoryComplaintsRepository(),
      usersRepository,
      roomsRepository,
      blocksRepository,
      auditService,
      now,
    );

    for (const [fullName, email, role] of [
      ["Root Admin", "admin@example.com", "ADMIN"],
      ["Wanda Warden", "warden@example.com", "WARDEN"],
      ["Terry Tech", "tech@example.com", "CARETAKER"],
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
      complaintsRouter: createComplaintsRouter(complaintsService, authenticateMiddleware),
    });
    request = supertest(app);

    warden = await login("warden@example.com");
    tech = await login("tech@example.com");
    const registered = await request
      .post("/api/v1/auth/register")
      .send({ fullName: "Stu Dent", email: "stu@example.com", password: PASSWORD })
      .expect(201);
    student = {
      userId: registered.body.data.user.id as string,
      accessToken: registered.body.data.tokens.accessToken as string,
    };
  });

  it("builds a room and files an URGENT ticket with SLA due stamped", async () => {
    const block = await request
      .post("/api/v1/blocks")
      .set(auth(warden))
      .send({ name: "Rosewood A" })
      .expect(201);
    blockId = block.body.data.id as string;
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
        category: "DOUBLE",
        acType: "NON_AC",
      })
      .expect(201);
    roomId = room.body.data.id as string;

    const created = await request
      .post("/api/v1/complaints")
      .set(auth(student))
      .send({
        roomId,
        category: "ELECTRICAL",
        title: "Sparking socket",
        description: "Socket sparks near the bed",
        priority: "URGENT",
      })
      .expect(201);
    ticketId = created.body.data.id as string;
    expect(created.body.data.blockId).toBe(blockId);
    expect(created.body.data.status).toBe("OPEN");
    // URGENT = 4h from the service clock (08:00 → 12:00).
    expect(created.body.data.slaDueAt).toBe("2026-12-15T12:00:00.000Z");
    expect(created.body.data.isBreached).toBe(false);
  });

  it("detects the breach once the clock passes the deadline", async () => {
    nowRef = new Date("2026-12-15T13:00:00.000Z"); // 60m overdue
    const view = await request.get(`/api/v1/complaints/${ticketId}`).set(auth(student)).expect(200);
    expect(view.body.data).toMatchObject({
      isBreached: true,
      overdueMinutes: 60,
      escalationLevel: 1,
    });

    const breaches = await request
      .get("/api/v1/complaints/sla/breaches")
      .set(auth(warden))
      .expect(200);
    expect((breaches.body.data as { id: string }[]).map((b) => b.id)).toEqual([ticketId]);

    // A LOW ticket created now is nowhere near its 72h deadline.
    await request
      .post("/api/v1/complaints")
      .set(auth(student))
      .send({
        category: "FURNITURE",
        title: "Wobbly chair",
        description: "Chair leg is loose",
        priority: "LOW",
      })
      .expect(201);
    const after = await request
      .get("/api/v1/complaints/sla/breaches")
      .set(auth(warden))
      .expect(200);
    expect(after.body.data).toHaveLength(1);
  });

  it("assigns the technician (warden-only) and walks the state machine", async () => {
    // Students cannot assign.
    await request
      .post(`/api/v1/complaints/${ticketId}/assign`)
      .set(auth(student))
      .send({ assignedToId: tech.userId })
      .expect(403);
    // Cannot resolve before assignment — the tech is not the assignee yet.
    await request
      .post(`/api/v1/complaints/${ticketId}/resolve`)
      .set(auth(tech))
      .send({ resolutionNotes: "Done" })
      .expect(403);

    const assigned = await request
      .post(`/api/v1/complaints/${ticketId}/assign`)
      .set(auth(warden))
      .send({ assignedToId: tech.userId })
      .expect(200);
    expect(assigned.body.data).toMatchObject({ status: "ASSIGNED", assignedToId: tech.userId });

    // Assignee starts work.
    const started = await request
      .post(`/api/v1/complaints/${ticketId}/start`)
      .set(auth(tech))
      .send({})
      .expect(200);
    expect(started.body.data.status).toBe("IN_PROGRESS");

    // Notes are mandatory (validator).
    await request
      .post(`/api/v1/complaints/${ticketId}/resolve`)
      .set(auth(tech))
      .send({ resolutionNotes: "  " })
      .expect(422);

    const resolved = await request
      .post(`/api/v1/complaints/${ticketId}/resolve`)
      .set(auth(tech))
      .send({ resolutionNotes: "Replaced socket; tested OK" })
      .expect(200);
    expect(resolved.body.data).toMatchObject({
      status: "RESOLVED",
      resolutionNotes: "Replaced socket; tested OK",
    });
    expect(resolved.body.data.resolvedAt).toBe("2026-12-15T13:00:00.000Z");

    // Breach list clears once resolved.
    const breaches = await request
      .get("/api/v1/complaints/sla/breaches")
      .set(auth(warden))
      .expect(200);
    expect((breaches.body.data as { id: string }[]).some((b) => b.id === ticketId)).toBe(false);
  });

  it("closes by the student and enforces terminal state", async () => {
    const closed = await request
      .post(`/api/v1/complaints/${ticketId}/close`)
      .set(auth(student))
      .send({})
      .expect(200);
    expect(closed.body.data.status).toBe("CLOSED");
    expect(closed.body.data.closedAt).toBeTruthy();

    await request
      .post(`/api/v1/complaints/${ticketId}/assign`)
      .set(auth(warden))
      .send({ assignedToId: tech.userId })
      .expect(409);
    await request
      .post(`/api/v1/complaints/${ticketId}/reopen`)
      .set(auth(tech))
      .send({})
      .expect(409);
  });

  it("records the lifecycle in the audit trail", async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    const admin = await login("admin@example.com");
    const trail = await request.get("/api/v1/audit-logs?limit=100").set(auth(admin)).expect(200);
    const transitions = (trail.body.data as { entity: string; action: string; entityId: string }[])
      .filter((e) => e.entity === "Complaint" && e.entityId === ticketId)
      .map((e) => e.action);
    expect(transitions).toContain("CREATE");
    expect(transitions.filter((a) => a === "STATUS_CHANGE").length).toBeGreaterThanOrEqual(4);
  });
});
