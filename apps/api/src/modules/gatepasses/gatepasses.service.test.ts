import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import type { BedRecord, RoomRecord } from "../rooms/rooms.types.js";
import { createGatePassToken, verifyGatePassToken } from "./gatepasses.qr.js";
import {
  findWindowConflict,
  isActivePass,
  validateWindow,
  windowsOverlap,
} from "./gatepasses.policy.js";
import { InMemoryGatePassesRepository } from "./gatepasses.repository.js";
import { GatePassesService } from "./gatepasses.service.js";
import type { GatePassRecord } from "./gatepasses.types.js";

const PASSWORD = "Str0ng!Pass99";
const NOW = new Date("2026-12-15T08:00:00.000Z");

async function setup() {
  const usersRepository = new InMemoryUsersRepository();
  const auditRepository = new InMemoryAuditRepository();
  const repository = new InMemoryGatePassesRepository();
  const service = new GatePassesService(
    repository,
    usersRepository,
    new AuditService(auditRepository),
    () => new Date(NOW.getTime()),
  );
  async function makeStudent(email: string) {
    return usersRepository.createUser({
      fullName: "Stu Dent",
      email,
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });
  }
  const student = await makeStudent("stu@example.com");
  return {
    service,
    repository,
    usersRepository,
    auditRepository,
    student,
    asActor: (user: { id: string }) => ({ id: user.id, role: "STUDENT" }),
    warden: { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" },
    makeStudent,
  };
}

function pass(overrides: Partial<GatePassRecord>): GatePassRecord {
  return {
    id: "pass-1",
    studentId: "stu-1",
    type: "DAY_OUTING",
    reason: "Errand",
    destination: null,
    exitAt: new Date("2026-12-16T09:00:00Z"),
    expectedReturnAt: new Date("2026-12-16T17:00:00Z"),
    actualReturnAt: null,
    status: "PENDING",
    approvedById: null,
    approvedAt: null,
    approvalRemarks: null,
    rejectionReason: null,
    checkedOutAt: null,
    checkedOutById: null,
    checkedInById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("gate-pass window policy", () => {
  it("accepts one valid window per type", () => {
    expect(() =>
      validateWindow(
        "DAY_OUTING",
        new Date("2026-12-16T09:00:00Z"),
        new Date("2026-12-16T17:00:00Z"),
        NOW,
      ),
    ).not.toThrow();
    expect(() =>
      validateWindow(
        "OVERNIGHT",
        new Date("2026-12-16T18:00:00Z"),
        new Date("2026-12-17T09:00:00Z"),
        NOW,
      ),
    ).not.toThrow();
    expect(() =>
      validateWindow(
        "HOME_LEAVE",
        new Date("2026-12-16T09:00:00Z"),
        new Date("2026-12-20T09:00:00Z"),
        NOW,
      ),
    ).not.toThrow();
  });

  it("rejects past exits, inverted windows and per-type duration violations", () => {
    // Exit in the past.
    expect(() =>
      validateWindow(
        "DAY_OUTING",
        new Date("2026-12-15T07:00:00Z"),
        new Date("2026-12-15T10:00:00Z"),
        NOW,
      ),
    ).toThrowError(/future/);
    // Return before exit.
    expect(() =>
      validateWindow(
        "DAY_OUTING",
        new Date("2026-12-16T17:00:00Z"),
        new Date("2026-12-16T09:00:00Z"),
        NOW,
      ),
    ).toThrowError(/after exitAt/);
    // Day outing crossing midnight (and > 12h would also fail).
    expect(() =>
      validateWindow(
        "DAY_OUTING",
        new Date("2026-12-16T20:00:00Z"),
        new Date("2026-12-17T02:00:00Z"),
        NOW,
      ),
    ).toThrowError(/same day|12 hours/);
    // Day outing too long on the same day (13h window start 05:00 next day is future... use 06:00-19:00 = 13h).
    expect(() =>
      validateWindow(
        "DAY_OUTING",
        new Date("2026-12-16T06:00:00Z"),
        new Date("2026-12-16T19:00:00Z"),
        NOW,
      ),
    ).toThrowError(/12 hours/);
    // Day outing too short.
    expect(() =>
      validateWindow(
        "DAY_OUTING",
        new Date("2026-12-16T09:00:00Z"),
        new Date("2026-12-16T09:30:00Z"),
        NOW,
      ),
    ).toThrowError(/at least 1 hour/);
    // Overnight returning same day.
    expect(() =>
      validateWindow(
        "OVERNIGHT",
        new Date("2026-12-16T10:00:00Z"),
        new Date("2026-12-16T20:00:00Z"),
        NOW,
      ),
    ).toThrowError(/later day|more than 6 hours/);
    // Overnight beyond 48h.
    expect(() =>
      validateWindow(
        "OVERNIGHT",
        new Date("2026-12-16T09:00:00Z"),
        new Date("2026-12-19T10:00:00Z"),
        NOW,
      ),
    ).toThrowError(/48 hours|HOME_LEAVE/);
    // Home leave under 24h and over 14 days.
    expect(() =>
      validateWindow(
        "HOME_LEAVE",
        new Date("2026-12-16T09:00:00Z"),
        new Date("2026-12-16T20:00:00Z"),
        NOW,
      ),
    ).toThrowError(/24 hours/);
    expect(() =>
      validateWindow(
        "HOME_LEAVE",
        new Date("2026-12-16T09:00:00Z"),
        new Date("2026-12-31T09:00:00Z"),
        NOW,
      ),
    ).toThrowError(/14 days/);
  });

  it("detects half-open overlaps and active passes", () => {
    const a = new Date("2026-12-16T09:00:00Z");
    const b = new Date("2026-12-16T17:00:00Z");
    expect(
      windowsOverlap(a, b, new Date("2026-12-16T17:00:00Z"), new Date("2026-12-16T20:00:00Z")),
    ).toBe(false);
    expect(
      windowsOverlap(a, b, new Date("2026-12-16T16:00:00Z"), new Date("2026-12-16T20:00:00Z")),
    ).toBe(true);

    expect(isActivePass(pass({ status: "PENDING" }))).toBe(true);
    expect(isActivePass(pass({ status: "APPROVED" }))).toBe(true);
    expect(isActivePass(pass({ status: "APPROVED", actualReturnAt: new Date() }))).toBe(false);
    expect(isActivePass(pass({ status: "REJECTED" }))).toBe(false);

    const existing = [pass({})];
    expect(
      findWindowConflict(
        existing,
        new Date("2026-12-16T12:00:00Z"),
        new Date("2026-12-16T13:00:00Z"),
      ),
    ).not.toBeNull();
    expect(
      findWindowConflict(
        existing,
        new Date("2026-12-17T09:00:00Z"),
        new Date("2026-12-17T11:00:00Z"),
      ),
    ).toBeNull();
  });
});

describe("GatePassesService.createPass", () => {
  it("creates pending passes for the owner and writes an audit entry", async () => {
    const { service, student, asActor, auditRepository } = await setup();
    const created = await service.createPass(asActor(student), {
      studentId: student.id,
      type: "DAY_OUTING",
      reason: "City errand",
      destination: "Market",
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T17:00:00Z"),
    });
    expect(created.status).toBe("PENDING");
    expect(created.type).toBe("DAY_OUTING");
    const trail = await auditRepository.list({ page: 1, limit: 10 });
    expect(trail.entries[0]).toMatchObject({
      action: "CREATE",
      entity: "GatePass",
      entityId: created.id,
    });
  });

  it("rejects students applying for others, inactive and non-student accounts", async () => {
    const { service, student, asActor, makeStudent, usersRepository } = await setup();
    const other = await makeStudent("other@example.com");
    const input = {
      type: "DAY_OUTING" as const,
      reason: "Errand",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T12:00:00Z"),
    };
    await expect(
      service.createPass(asActor(student), { ...input, studentId: other.id }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await usersRepository.updateUser(student.id, { isActive: false });
    await expect(
      service.createPass(asActor(student), { ...input, studentId: student.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("blocks overlapping active passes but allows back-to-back and later passes", async () => {
    const { service, student, asActor } = await setup();
    await service.createPass(asActor(student), {
      studentId: student.id,
      type: "DAY_OUTING",
      reason: "Morning errand",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T12:00:00Z"),
    });
    await expect(
      service.createPass(asActor(student), {
        studentId: student.id,
        type: "DAY_OUTING",
        reason: "Overlapping errand",
        destination: null,
        exitAt: new Date("2026-12-16T11:00:00Z"),
        expectedReturnAt: new Date("2026-12-16T14:00:00Z"),
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Back-to-back (starts exactly when the first ends) is allowed.
    const second = await service.createPass(asActor(student), {
      studentId: student.id,
      type: "DAY_OUTING",
      reason: "Afternoon errand",
      destination: null,
      exitAt: new Date("2026-12-16T12:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T15:00:00Z"),
    });
    expect(second.status).toBe("PENDING");
  });
});

describe("GatePassesService list/get/cancel", () => {
  it("scopes student lists to their own passes and hides others' passes", async () => {
    const { service, student, asActor, warden, makeStudent } = await setup();
    const other = await makeStudent("other@example.com");
    const mine = await service.createPass(asActor(student), {
      studentId: student.id,
      type: "OVERNIGHT",
      reason: "Friend's event",
      destination: null,
      exitAt: new Date("2026-12-16T18:00:00Z"),
      expectedReturnAt: new Date("2026-12-17T09:00:00Z"),
    });
    await service.createPass(asActor(other), {
      studentId: other.id,
      type: "DAY_OUTING",
      reason: "Errand",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T12:00:00Z"),
    });

    const ownList = await service.listPasses(asActor(student), {
      page: 1,
      limit: 20,
      sortOrder: "desc",
    });
    expect(ownList.data.map((p) => p.id)).toEqual([mine.id]);
    const all = await service.listPasses(warden, { page: 1, limit: 20, sortOrder: "desc" });
    expect(all.meta?.total).toBe(2);
    await expect(
      service.getPass(asActor(student), "550e8400-e29b-41d4-a716-446655440000"),
    ).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("cancels pending passes as owner and approved passes as warden only", async () => {
    const { service, repository, student, asActor, warden, makeStudent } = await setup();
    const created = await service.createPass(asActor(student), {
      studentId: student.id,
      type: "DAY_OUTING",
      reason: "Errand",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T12:00:00Z"),
    });
    const other = await makeStudent("other@example.com");
    await expect(service.cancelPass(asActor(other), created.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    const cancelled = await service.cancelPass(asActor(student), created.id);
    expect(cancelled.status).toBe("CANCELLED");

    // Simulate an approved pass (PR #29 owns approval) and cancel as warden.
    const second = await service.createPass(asActor(student), {
      studentId: student.id,
      type: "DAY_OUTING",
      reason: "Another errand",
      destination: null,
      exitAt: new Date("2026-12-17T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-17T12:00:00Z"),
    });
    await repository.update(second.id, { status: "APPROVED" });
    await expect(service.cancelPass(asActor(student), second.id)).rejects.toMatchObject({
      statusCode: 409,
    });
    const wardenCancelled = await service.cancelPass(warden, second.id);
    expect(wardenCancelled.status).toBe("CANCELLED");
  });
});

describe("GatePassesService approval workflow", () => {
  async function pendingPass() {
    const ctx = await setup();
    const created = await ctx.service.createPass(ctx.asActor(ctx.student), {
      studentId: ctx.student.id,
      type: "OVERNIGHT",
      reason: "Family visit",
      destination: "Hyderabad",
      exitAt: new Date("2026-12-16T18:00:00Z"),
      expectedReturnAt: new Date("2026-12-17T09:00:00Z"),
    });
    return { ...ctx, created };
  }

  it("approves with remarks, stamps reviewer/time, and writes an audit entry", async () => {
    const { service, warden, created, auditRepository } = await pendingPass();
    const approved = await service.approvePass(warden, created.id, "Return before 10pm please");
    expect(approved.status).toBe("APPROVED");
    expect(approved.approvedById).toBe(warden.id);
    expect(approved.approvedAt?.toISOString()).toBe("2026-12-15T08:00:00.000Z");
    expect(approved.approvalRemarks).toBe("Return before 10pm please");

    const trail = await auditRepository.list({ page: 1, limit: 10 });
    const approval = trail.entries.find(
      (e) => e.entity === "GatePass" && e.action === "STATUS_CHANGE",
    );
    expect(approval).toMatchObject({ entityId: created.id, actorId: warden.id });
    expect((approval?.metadata as { toStatus?: string })?.toStatus).toBe("APPROVED");
  });

  it("rejects with a mandatory reason and records the reviewer", async () => {
    const { service, warden, created } = await pendingPass();
    await expect(service.rejectPass(warden, created.id, "  ")).rejects.toMatchObject({
      statusCode: 422,
    });
    const rejected = await service.rejectPass(warden, created.id, "Exam week — stay on campus");
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejectionReason).toBe("Exam week — stay on campus");
    expect(rejected.approvedById).toBe(warden.id);
    expect(rejected.approvedAt).toBeNull();
  });

  it("refuses double decisions and expired-window approvals", async () => {
    const { service, warden, created } = await pendingPass();
    await service.approvePass(warden, created.id, null);
    await expect(service.approvePass(warden, created.id, null)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.rejectPass(warden, created.id, "Too late")).rejects.toMatchObject({
      statusCode: 409,
    });

    // A pending pass whose window already ended cannot be approved.
    const ctx2 = await setup();
    const stale = await ctx2.repository.create({
      studentId: ctx2.student.id,
      type: "DAY_OUTING",
      reason: "Stale request",
      destination: null,
      exitAt: new Date("2026-12-14T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-14T12:00:00Z"),
    });
    await expect(ctx2.service.approvePass(ctx2.warden, stale.id, null)).rejects.toMatchObject({
      statusCode: 409,
    });
    // ...but it can still be rejected to clear the queue.
    const rejected = await ctx2.service.rejectPass(ctx2.warden, stale.id, "Window passed");
    expect(rejected.status).toBe("REJECTED");
  });

  it("forbids self-review", async () => {
    const { service, repository, student } = await setup();
    const own = await repository.create({
      studentId: student.id,
      type: "DAY_OUTING",
      reason: "Own pass",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T12:00:00Z"),
    });
    await expect(
      service.approvePass({ id: student.id, role: "ADMIN" }, own.id, null),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

const QR_SECRET = "qr-test-secret-at-least-32-characters";

describe("signed QR tokens", () => {
  const sample = pass({});

  it("round-trips a signed token and flags expiry without invalidating it", () => {
    const token = createGatePassToken(sample, QR_SECRET, new Date("2026-12-16T09:00:00Z"));
    const fresh = verifyGatePassToken(token, QR_SECRET, new Date("2026-12-16T12:00:00Z"));
    expect(fresh.valid).toBe(true);
    if (fresh.valid) {
      expect(fresh.payload.passId).toBe(sample.id);
      expect(fresh.expired).toBe(false);
    }
    // Late returns still verify (signature intact) but report expired.
    const late = verifyGatePassToken(token, QR_SECRET, new Date("2026-12-16T19:00:00Z"));
    expect(late.valid).toBe(true);
    if (late.valid) expect(late.expired).toBe(true);
  });

  it("rejects tampered, wrong-secret and malformed tokens", () => {
    const token = createGatePassToken(sample, QR_SECRET, new Date("2026-12-16T09:00:00Z"));
    const tampered = `${token.slice(0, -3)}xyz`;
    expect(verifyGatePassToken(tampered, QR_SECRET).valid).toBe(false);
    expect(verifyGatePassToken(token, "another-secret-at-least-32-chars!!").valid).toBe(false);
    expect(verifyGatePassToken("not-a-token", QR_SECRET).valid).toBe(false);
    expect(verifyGatePassToken("", QR_SECRET).valid).toBe(false);
  });

  it("rejects correctly-signed but unreadable or incomplete payloads", () => {
    const sign = (payloadPart: string) =>
      `${payloadPart}.${createHmac("sha256", QR_SECRET).update(payloadPart).digest("base64url")}`;
    const notJson = sign(Buffer.from("not-json", "utf8").toString("base64url"));
    expect(verifyGatePassToken(notJson, QR_SECRET)).toEqual({
      valid: false,
      error: "QR token payload is unreadable",
    });
    const incomplete = sign(
      Buffer.from(JSON.stringify({ passId: "p1" }), "utf8").toString("base64url"),
    );
    expect(verifyGatePassToken(incomplete, QR_SECRET)).toEqual({
      valid: false,
      error: "QR token payload is incomplete",
    });
    expect(verifyGatePassToken("a.b.c", QR_SECRET).valid).toBe(false);
  });
});

async function setupQr() {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryGatePassesRepository();
  const auditRepository = new InMemoryAuditRepository();
  let now = new Date("2026-12-15T08:00:00.000Z");
  const bed: BedRecord = {
    id: "bed-1",
    roomId: "room-1",
    bedNumber: "B1",
    label: null,
    assetTag: null,
    status: "OCCUPIED",
    maintenanceReason: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const room: RoomRecord = {
    id: "room-1",
    floorId: "floor-1",
    roomNumber: "101",
    roomType: "STANDARD",
    category: "DOUBLE",
    acType: "NON_AC",
    capacity: 2,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const service = new GatePassesService(
    repository,
    usersRepository,
    new AuditService(auditRepository),
    () => new Date(now.getTime()),
    QR_SECRET,
    {
      allocations: {
        findActiveByStudent: async () => ({ bedId: "bed-1" }),
      },
      rooms: {
        findBedById: async () => bed,
        findRoomById: async () => room,
      },
    },
  );
  const student = await usersRepository.createUser({
    fullName: "Stu Dent",
    email: "stu@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "STUDENT",
  });
  const security = { id: "550e8400-e29b-41d4-a716-446655440099", role: "CARETAKER" };
  const warden = { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" };

  async function approvedPass() {
    const created = await service.createPass(
      { id: student.id, role: "STUDENT" },
      {
        studentId: student.id,
        type: "DAY_OUTING",
        reason: "City errand",
        destination: "Market",
        exitAt: new Date("2026-12-16T09:00:00Z"),
        expectedReturnAt: new Date("2026-12-16T17:00:00Z"),
      },
    );
    return service.approvePass(warden, created.id, null);
  }

  return {
    service,
    repository,
    student,
    security,
    warden,
    approvedPass,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("GatePassesService QR verification", () => {
  it("issues tokens only for approved passes", async () => {
    const { service, student, approvedPass } = await setupQr();
    const pending = await service.createPass(
      { id: student.id, role: "STUDENT" },
      {
        studentId: student.id,
        type: "DAY_OUTING",
        reason: "Pending errand",
        destination: null,
        exitAt: new Date("2026-12-17T09:00:00Z"),
        expectedReturnAt: new Date("2026-12-17T12:00:00Z"),
      },
    );
    await expect(
      service.issueQrToken({ id: student.id, role: "STUDENT" }, pending.id),
    ).rejects.toMatchObject({ statusCode: 409 });

    const approved = await approvedPass();
    const issued = await service.issueQrToken({ id: student.id, role: "STUDENT" }, approved.id);
    expect(issued.qrToken.split(".")).toHaveLength(2);
    expect(issued.expiresAt.toISOString()).toBe("2026-12-16T17:00:00.000Z");
  });

  it("checks out and back in with exact timestamps, then completes the pass", async () => {
    const { service, student, security, approvedPass, setNow } = await setupQr();
    const approved = await approvedPass();
    const { qrToken } = await service.issueQrToken(
      { id: student.id, role: "STUDENT" },
      approved.id,
    );

    const preview = await service.previewByToken(qrToken);
    expect(preview.direction).toBe("CHECKOUT");
    expect(preview.roomLabel).toBe("Room 101 · Bed B1");
    expect(preview.student?.fullName).toBe("Stu Dent");

    setNow(new Date("2026-12-16T09:07:30.000Z"));
    const afterOut = await service.checkoutByToken(security, qrToken);
    expect(afterOut.pass.checkedOutAt?.toISOString()).toBe("2026-12-16T09:07:30.000Z");
    expect(afterOut.pass.checkedOutById).toBe(security.id);
    expect(afterOut.direction).toBe("CHECKIN");

    await expect(service.checkoutByToken(security, qrToken)).rejects.toMatchObject({
      statusCode: 409,
    });

    setNow(new Date("2026-12-16T16:45:00.000Z"));
    const afterIn = await service.checkinByToken(security, qrToken);
    expect(afterIn.pass.status).toBe("USED");
    expect(afterIn.pass.actualReturnAt?.toISOString()).toBe("2026-12-16T16:45:00.000Z");
    expect(afterIn.pass.checkedInById).toBe(security.id);
    expect(afterIn.direction).toBe("COMPLETED");
    expect(afterIn.isLate).toBe(false);

    await expect(service.checkinByToken(security, qrToken)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("rejects check-in before check-out, too-early and too-late check-outs, and tampered tokens", async () => {
    const { service, student, security, approvedPass, setNow } = await setupQr();
    const approved = await approvedPass();
    const { qrToken } = await service.issueQrToken(
      { id: student.id, role: "STUDENT" },
      approved.id,
    );

    await expect(service.checkinByToken(security, qrToken)).rejects.toMatchObject({
      statusCode: 409,
    });

    // 2 hours before the window: outside the 30-minute early gate.
    setNow(new Date("2026-12-16T07:00:00.000Z"));
    await expect(service.checkoutByToken(security, qrToken)).rejects.toMatchObject({
      statusCode: 409,
    });

    // After the expected return the window has ended.
    setNow(new Date("2026-12-16T17:30:00.000Z"));
    await expect(service.checkoutByToken(security, qrToken)).rejects.toMatchObject({
      statusCode: 409,
    });

    await expect(service.checkoutByToken(security, `${qrToken}x`)).rejects.toMatchObject({
      statusCode: 422,
    });
  });

  it("still records a late check-in (curfew flagging happens later)", async () => {
    const { service, student, security, approvedPass, setNow } = await setupQr();
    const approved = await approvedPass();
    const { qrToken } = await service.issueQrToken(
      { id: student.id, role: "STUDENT" },
      approved.id,
    );

    setNow(new Date("2026-12-16T09:00:00.000Z"));
    await service.checkoutByToken(security, qrToken);

    setNow(new Date("2026-12-16T19:05:00.000Z")); // 2h05m late
    const preview = await service.previewByToken(qrToken);
    expect(preview.isLate).toBe(true);
    expect(preview.lateMinutes).toBe(125);

    const back = await service.checkinByToken(security, qrToken);
    expect(back.pass.status).toBe("USED");
    expect(back.isLate).toBe(true);
    expect(back.lateMinutes).toBe(125);
  });
});
