import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryVisitorsRepository } from "./visitors.repository.js";
import { VisitorsService, maskIdProofNumber } from "./visitors.service.js";

const PASSWORD = "Str0ng!Pass99";

async function setup() {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryVisitorsRepository();
  const auditRepository = new InMemoryAuditRepository();
  let now = new Date("2026-12-15T10:00:00.000Z");
  const service = new VisitorsService(
    repository,
    usersRepository,
    usersRepository,
    {},
    new AuditService(auditRepository),
    () => new Date(now.getTime()),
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
  const other = await makeStudent("other@example.com");
  const caretaker = await usersRepository.createUser({
    fullName: "Sam Security",
    email: "security@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "CARETAKER",
  });

  return {
    service,
    repository,
    usersRepository,
    auditRepository,
    student,
    other,
    caretaker,
    asStudent: { id: student.id, role: "STUDENT" },
    asOther: { id: other.id, role: "STUDENT" },
    asSecurity: { id: caretaker.id, role: "CARETAKER" },
    makeStudent,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("maskIdProofNumber", () => {
  it("keeps only the last four characters", () => {
    expect(maskIdProofNumber("1234-5678-9012")).toBe("••••9012");
    expect(maskIdProofNumber("AB12345")).toBe("••••2345");
  });
});

describe("VisitorsService", () => {
  it("pre-registers visitors, masking ID proof at rest", async () => {
    const ctx = await setup();
    const created = await ctx.service.createVisitor(ctx.asStudent, {
      hostId: ctx.student.id,
      visitorName: "Dad",
      phone: "+91 90000-00000",
      purpose: "Family visit",
      expectedAt: new Date("2026-12-16T10:00:00Z"),
      idProofType: "AADHAAR",
      idProofNumber: "1234-5678-9012",
    });
    expect(created.status).toBe("EXPECTED");
    expect(created.idProofNumberMasked).toBe("••••9012");
    expect(created.hostLabel).toContain("Stu Dent");
    // The full number is nowhere in the stored record.
    expect(JSON.stringify(created)).not.toContain("5678");
  });

  it("enforces host ownership and host validity", async () => {
    const ctx = await setup();
    await expect(
      ctx.service.createVisitor(ctx.asStudent, {
        hostId: ctx.other.id,
        visitorName: "Friend",
        phone: null,
        purpose: null,
        expectedAt: null,
        idProofType: null,
        idProofNumber: null,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      ctx.service.createVisitor(ctx.asSecurity, {
        hostId: "550e8400-e29b-41d4-a716-446655440000",
        visitorName: "Ghost",
        phone: null,
        purpose: null,
        expectedAt: null,
        idProofType: null,
        idProofNumber: null,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("requires ID proof at check-in and stamps exact times", async () => {
    const ctx = await setup();
    const created = await ctx.service.createVisitor(ctx.asStudent, {
      hostId: ctx.student.id,
      visitorName: "Mom",
      phone: null,
      purpose: null,
      expectedAt: null,
      idProofType: null,
      idProofNumber: null,
    });

    // No proof on file or supplied → 422.
    await expect(ctx.service.checkIn(ctx.asSecurity, created.id, {})).rejects.toMatchObject({
      statusCode: 422,
    });

    const checkedIn = await ctx.service.checkIn(ctx.asSecurity, created.id, {
      idProofType: "PASSPORT",
      idProofNumber: "Z1234567",
    });
    expect(checkedIn.status).toBe("CHECKED_IN");
    expect(checkedIn.checkedInAt?.toISOString()).toBe("2026-12-15T10:00:00.000Z");
    expect(checkedIn.idProofNumberMasked).toBe("••••4567");

    // Double check-in → 409.
    await expect(ctx.service.checkIn(ctx.asSecurity, created.id, {})).rejects.toMatchObject({
      statusCode: 409,
    });

    ctx.setNow(new Date("2026-12-15T11:30:00.000Z"));
    const checkedOut = await ctx.service.checkOut(ctx.asSecurity, created.id);
    expect(checkedOut.status).toBe("CHECKED_OUT");
    expect(checkedOut.checkedOutAt?.toISOString()).toBe("2026-12-15T11:30:00.000Z");
    expect(checkedOut.durationMinutes).toBe(90);

    await expect(ctx.service.checkOut(ctx.asSecurity, created.id)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("cancels expected visits by host or security only", async () => {
    const ctx = await setup();
    const created = await ctx.service.createVisitor(ctx.asStudent, {
      hostId: ctx.student.id,
      visitorName: "Cousin",
      phone: null,
      purpose: null,
      expectedAt: null,
      idProofType: null,
      idProofNumber: null,
    });
    await expect(ctx.service.cancelVisitor(ctx.asOther, created.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    const cancelled = await ctx.service.cancelVisitor(ctx.asSecurity, created.id);
    expect(cancelled.status).toBe("CANCELLED");
    await expect(ctx.service.cancelVisitor(ctx.asSecurity, created.id)).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("scopes student lists and searches hosts by name fragment", async () => {
    const ctx = await setup();
    await ctx.service.createVisitor(ctx.asStudent, {
      hostId: ctx.student.id,
      visitorName: "Uncle",
      phone: null,
      purpose: null,
      expectedAt: null,
      idProofType: null,
      idProofNumber: null,
    });

    const own = await ctx.service.listVisitors(ctx.asStudent, {
      page: 1,
      limit: 20,
      sortOrder: "desc",
    });
    expect(own.meta?.total).toBe(1);
    const otherView = await ctx.service.listVisitors(ctx.asOther, {
      page: 1,
      limit: 20,
      sortOrder: "desc",
    });
    expect(otherView.meta?.total).toBe(0);

    const hosts = await ctx.service.searchHosts("stu@");
    expect(hosts.map((h) => h.email)).toContain("stu@example.com");
    expect(hosts.every((h) => h.id !== ctx.caretaker.id)).toBe(true);
  });
});
