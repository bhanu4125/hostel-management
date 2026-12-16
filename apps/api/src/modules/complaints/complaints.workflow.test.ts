import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryComplaintsRepository } from "./complaints.repository.js";
import { ComplaintsService } from "./complaints.service.js";
import { ALLOWED_TRANSITIONS } from "./complaints.transitions.js";

const PASSWORD = "Str0ng!Pass99";

async function setup() {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryComplaintsRepository();
  const auditRepository = new InMemoryAuditRepository();
  let now = new Date("2026-12-15T10:00:00.000Z");
  const service = new ComplaintsService(
    repository,
    usersRepository,
    undefined,
    undefined,
    new AuditService(auditRepository),
    () => new Date(now.getTime()),
  );
  async function makeUser(email: string, role: "STUDENT" | "CARETAKER" | "WARDEN") {
    return usersRepository.createUser({
      fullName: role === "STUDENT" ? "Stu Dent" : "Tech One",
      email,
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role,
    });
  }
  const student = await makeUser("stu@example.com", "STUDENT");
  const tech = await makeUser("tech@example.com", "CARETAKER");
  const tech2 = await makeUser("tech2@example.com", "CARETAKER");
  const warden = { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" };
  const asStudent = { id: student.id, role: "STUDENT" };
  const asTech = { id: tech.id, role: "CARETAKER" };
  const asTech2 = { id: tech2.id, role: "CARETAKER" };

  async function filedComplaint() {
    return service.createComplaint(asStudent, {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "ELECTRICAL",
      title: "Fan broken",
      description: "Ceiling fan stopped",
      priority: "HIGH",
    });
  }

  return {
    service,
    repository,
    auditRepository,
    student,
    tech,
    tech2,
    warden,
    asStudent,
    asTech,
    asTech2,
    makeUser,
    filedComplaint,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("state machine table", () => {
  it("only allows the documented transitions", () => {
    expect(ALLOWED_TRANSITIONS.OPEN).toEqual(["ASSIGNED"]);
    expect(ALLOWED_TRANSITIONS.ASSIGNED).toEqual(["ASSIGNED", "IN_PROGRESS"]);
    expect(ALLOWED_TRANSITIONS.IN_PROGRESS).toEqual(["RESOLVED"]);
    expect(ALLOWED_TRANSITIONS.RESOLVED).toEqual(["IN_PROGRESS", "CLOSED"]);
    expect(ALLOWED_TRANSITIONS.CLOSED).toEqual([]);
  });
});

describe("technician workflow", () => {
  it("runs Open → Assigned → In Progress → Resolved → Closed with audits", async () => {
    const ctx = await setup();
    const complaint = await ctx.filedComplaint();

    const assigned = await ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech.id);
    expect(assigned).toMatchObject({ status: "ASSIGNED", assignedToId: ctx.tech.id });

    const started = await ctx.service.startWork(ctx.asTech, complaint.id);
    expect(started.status).toBe("IN_PROGRESS");

    const resolved = await ctx.service.resolveComplaint(
      ctx.asTech,
      complaint.id,
      "Replaced motor; fan running",
    );
    expect(resolved).toMatchObject({
      status: "RESOLVED",
      resolutionNotes: "Replaced motor; fan running",
    });
    expect(resolved.resolvedAt?.toISOString()).toBe("2026-12-15T10:00:00.000Z");

    const closed = await ctx.service.closeComplaint(ctx.asStudent, complaint.id);
    expect(closed.status).toBe("CLOSED");
    expect(closed.closedAt?.toISOString()).toBe("2026-12-15T10:00:00.000Z");

    const trail = await ctx.auditRepository.list({ page: 1, limit: 20 });
    const transitions = trail.entries
      .filter((e) => e.entity === "Complaint" && e.action === "STATUS_CHANGE")
      .map((e) => (e.metadata as { toStatus?: string })?.toStatus)
      .reverse(); // audit listing is newest-first
    expect(transitions).toEqual(["ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]);
  });

  it("enforces transition order (no skipping, no acting on closed)", async () => {
    const ctx = await setup();
    const complaint = await ctx.filedComplaint();

    // Cannot start or resolve before assignment.
    await expect(ctx.service.startWork(ctx.warden, complaint.id)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(
      ctx.service.resolveComplaint(ctx.warden, complaint.id, "Done"),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(ctx.service.closeComplaint(ctx.asStudent, complaint.id)).rejects.toMatchObject({
      statusCode: 409,
    });

    await ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech.id);
    // ASSIGNED → RESOLVED directly is not allowed (must start first).
    await expect(
      ctx.service.resolveComplaint(ctx.asTech, complaint.id, "Done"),
    ).rejects.toMatchObject({ statusCode: 409 });

    await ctx.service.startWork(ctx.asTech, complaint.id);
    await expect(ctx.service.startWork(ctx.asTech, complaint.id)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("validates assignees and supports reassignment", async () => {
    const ctx = await setup();
    const complaint = await ctx.filedComplaint();

    // Students cannot be technicians.
    await expect(
      ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.student.id),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      ctx.service.assignComplaint(ctx.warden, complaint.id, "550e8400-e29b-41d4-a716-446655440000"),
    ).rejects.toMatchObject({ statusCode: 404 });

    await ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech.id);
    const reassigned = await ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech2.id);
    expect(reassigned.assignedToId).toBe(ctx.tech2.id);

    // The previous technician can no longer start work.
    await expect(ctx.service.startWork(ctx.asTech, complaint.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    const started = await ctx.service.startWork(ctx.asTech2, complaint.id);
    expect(started.status).toBe("IN_PROGRESS");
  });

  it("requires resolution notes and allows reopen-before-close", async () => {
    const ctx = await setup();
    const complaint = await ctx.filedComplaint();
    await ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech.id);
    await ctx.service.startWork(ctx.asTech, complaint.id);

    await expect(
      ctx.service.resolveComplaint(ctx.asTech, complaint.id, "  "),
    ).rejects.toMatchObject({
      statusCode: 422,
    });
    await ctx.service.resolveComplaint(ctx.asTech, complaint.id, "First fix");
    const reopened = await ctx.service.reopenComplaint(ctx.asTech, complaint.id);
    expect(reopened.status).toBe("IN_PROGRESS");
    expect(reopened.resolvedAt).toBeNull();

    // A non-assignee student cannot reopen.
    await expect(ctx.service.reopenComplaint(ctx.asStudent, complaint.id)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("lets only the student or warden close, and nothing acts on CLOSED", async () => {
    const ctx = await setup();
    const complaint = await ctx.filedComplaint();
    await ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech.id);
    await ctx.service.startWork(ctx.asTech, complaint.id);
    await ctx.service.resolveComplaint(ctx.asTech, complaint.id, "Fixed");

    // The technician cannot close their own ticket.
    await expect(ctx.service.closeComplaint(ctx.asTech, complaint.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    await ctx.service.closeComplaint(ctx.warden, complaint.id);
    await expect(
      ctx.service.assignComplaint(ctx.warden, complaint.id, ctx.tech.id),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(ctx.service.reopenComplaint(ctx.warden, complaint.id)).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});
