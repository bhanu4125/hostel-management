import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import {
  assertWithinCutoff,
  calculateRebate,
  isWithinCutoff,
  monthRange,
  optOutDeadline,
} from "./meal-opt-outs.policy.js";
import { InMemoryMealOptOutsRepository } from "./meal-opt-outs.repository.js";
import { MealOptOutsService } from "./meal-opt-outs.service.js";

const PASSWORD = "Str0ng!Pass99";

async function setup(initialNow = "2026-12-15T08:00:00.000Z") {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryMealOptOutsRepository();
  const auditRepository = new InMemoryAuditRepository();
  let now = new Date(initialNow);
  const service = new MealOptOutsService(
    repository,
    usersRepository,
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
  return {
    service,
    repository,
    usersRepository,
    auditRepository,
    student,
    asActor: (user: { id: string }) => ({ id: user.id, role: "STUDENT" }),
    manager: { id: "550e8400-e29b-41d4-a716-446655440001", role: "MESS_MANAGER" },
    makeStudent,
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("opt-out policy", () => {
  it("computes per-meal deadlines from meal start minus lead hours", () => {
    const date = new Date("2026-12-20T00:00:00Z");
    // Breakfast 07:30 − 12h = previous day 19:30.
    expect(optOutDeadline(date, "BREAKFAST").toISOString()).toBe("2026-12-19T19:30:00.000Z");
    // Lunch 12:30 − 12h = same day 00:30.
    expect(optOutDeadline(date, "LUNCH").toISOString()).toBe("2026-12-20T00:30:00.000Z");
    // Snacks 16:30 − 8h = same day 08:30.
    expect(optOutDeadline(date, "SNACKS").toISOString()).toBe("2026-12-20T08:30:00.000Z");
    // Dinner 19:30 − 12h = same day 07:30.
    expect(optOutDeadline(date, "DINNER").toISOString()).toBe("2026-12-20T07:30:00.000Z");
  });

  it("enforces cutoff inclusively at the deadline instant", () => {
    const date = new Date("2026-12-20T00:00:00Z");
    expect(isWithinCutoff(date, "DINNER", new Date("2026-12-20T07:30:00Z"))).toBe(true);
    expect(isWithinCutoff(date, "DINNER", new Date("2026-12-20T07:30:01Z"))).toBe(false);
    expect(() => assertWithinCutoff(date, "DINNER", new Date("2026-12-20T09:00:00Z"))).toThrowError(
      /cutoff/i,
    );
  });

  it("prices rebates in integer minor units and ranges months", () => {
    expect(calculateRebate(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"])).toBe(
      4000 + 6000 + 2500 + 6000,
    );
    expect(calculateRebate([])).toBe(0);
    const { from, toExclusive } = monthRange("2026-12");
    expect(from.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(toExclusive.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(() => monthRange("2026-13")).toThrowError(/YYYY-MM/);
  });
});

describe("MealOptOutsService", () => {
  it("creates opt-outs before the cutoff and rejects duplicates", async () => {
    const { service, student, asActor } = await setup();
    const created = await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "LUNCH",
      reason: "Home trip",
    });
    expect(created.mealType).toBe("LUNCH");
    await expect(
      service.createOptOut(asActor(student), {
        studentId: student.id,
        date: new Date("2026-12-20T00:00:00Z"),
        mealType: "LUNCH",
        reason: "Again",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects opt-outs after the cutoff with the deadline in the message", async () => {
    const { service, student, asActor, setNow } = await setup();
    // Dinner on 2026-12-20 has a 07:30 deadline; move the clock past it.
    setNow(new Date("2026-12-20T08:00:00.000Z"));
    await expect(
      service.createOptOut(asActor(student), {
        studentId: student.id,
        date: new Date("2026-12-20T00:00:00Z"),
        mealType: "DINNER",
        reason: null,
      }),
    ).rejects.toThrowError(/cutoff.*2026-12-20T07:30/i);
  });

  it("enforces ownership and account validity", async () => {
    const { service, student, asActor, makeStudent, usersRepository } = await setup();
    const other = await makeStudent("other@example.com");
    const input = {
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "BREAKFAST" as const,
      reason: null,
    };
    await expect(
      service.createOptOut(asActor(student), { ...input, studentId: other.id }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await usersRepository.updateUser(student.id, { isActive: false });
    await expect(
      service.createOptOut(asActor(student), { ...input, studentId: student.id }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("cancels only before the cutoff, by owner or staff", async () => {
    const { service, student, asActor, manager, setNow, makeStudent } = await setup();
    const other = await makeStudent("other@example.com");
    const created = await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "DINNER",
      reason: null,
    });
    await expect(service.cancelOptOut(asActor(other), created.id)).rejects.toMatchObject({
      statusCode: 403,
    });

    // Past the dinner deadline (07:30 on the 20th) cancellation is also closed.
    setNow(new Date("2026-12-20T08:00:00.000Z"));
    await expect(service.cancelOptOut(asActor(student), created.id)).rejects.toMatchObject({
      statusCode: 422,
    });

    // Back before the deadline, staff can cancel on the student's behalf.
    setNow(new Date("2026-12-19T08:00:00.000Z"));
    const cancelled = await service.cancelOptOut(manager, created.id);
    expect(cancelled.id).toBe(created.id);
  });

  it("summarizes monthly rebates with per-meal counts", async () => {
    const { service, student, asActor } = await setup();
    await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "BREAKFAST",
      reason: null,
    });
    await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "LUNCH",
      reason: null,
    });
    await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-21T00:00:00Z"),
      mealType: "LUNCH",
      reason: null,
    });
    await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2027-01-05T00:00:00Z"),
      mealType: "DINNER",
      reason: null,
    });

    const december = await service.getRebateSummary(asActor(student), student.id, "2026-12");
    expect(december.totalOptOuts).toBe(3);
    expect(december.countByMeal).toEqual({ BREAKFAST: 1, LUNCH: 2, SNACKS: 0, DINNER: 0 });
    expect(december.totalRebateMinor).toBe(4000 + 6000 + 6000);

    const january = await service.getRebateSummary(asActor(student), student.id, "2027-01");
    expect(january.totalRebateMinor).toBe(6000);
  });

  it("previews rebates without persisting, flagging cutoff status per meal", async () => {
    const { service } = await setup("2026-12-20T01:00:00.000Z");
    const preview = service.previewRebate(new Date("2026-12-20T00:00:00Z"), [
      "BREAKFAST",
      "LUNCH",
      "DINNER",
    ]);
    expect(preview.totalRebateMinor).toBe(4000 + 6000 + 6000);
    // At 01:00 on the 20th: breakfast deadline (19th 19:30) passed; lunch (00:30) passed; dinner (07:30) open.
    expect(preview.lines.map((l) => l.withinCutoff)).toEqual([false, false, true]);
  });

  it("scopes student lists to their own opt-outs", async () => {
    const { service, student, asActor, manager, makeStudent } = await setup();
    await service.createOptOut(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "SNACKS",
      reason: null,
    });
    const other = await makeStudent("other@example.com");
    await service.createOptOut(asActor(other), {
      studentId: other.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "SNACKS",
      reason: null,
    });
    const own = await service.listOptOuts(asActor(student), {
      page: 1,
      limit: 20,
      sortOrder: "asc",
    });
    expect(own.meta?.total).toBe(1);
    const all = await service.listOptOuts(manager, { page: 1, limit: 20, sortOrder: "asc" });
    expect(all.meta?.total).toBe(2);
  });
});
