import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { summarizeFeedback } from "./mess-feedback.aggregate.js";
import { InMemoryMealFeedbackRepository } from "./mess-feedback.repository.js";
import { MealFeedbackService } from "./mess-feedback.service.js";
import type { MealFeedbackRecord } from "./mess-feedback.types.js";

const PASSWORD = "Str0ng!Pass99";

function entry(overrides: Partial<MealFeedbackRecord>): MealFeedbackRecord {
  return {
    id: "fb-1",
    studentId: "s1",
    date: new Date("2026-12-19T00:00:00Z"),
    mealType: "LUNCH",
    rating: 4,
    comment: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("summarizeFeedback", () => {
  it("aggregates per-meal averages, distributions, overall and trend", () => {
    const entries = [
      entry({ id: "1", mealType: "LUNCH", rating: 5 }),
      entry({ id: "2", mealType: "LUNCH", rating: 3 }),
      entry({ id: "3", mealType: "BREAKFAST", rating: 4, date: new Date("2026-12-20T00:00:00Z") }),
      entry({
        id: "4",
        mealType: "BREAKFAST",
        rating: 2,
        date: new Date("2026-12-20T00:00:00Z"),
      }),
    ];
    const summary = summarizeFeedback(entries, { from: "2026-12-19", to: "2026-12-20" });
    expect(summary.overall).toEqual({ count: 4, averageRating: 3.5 });
    expect(summary.byMeal.LUNCH).toMatchObject({ count: 2, averageRating: 4 });
    expect(summary.byMeal.LUNCH.distribution).toEqual({ 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 });
    expect(summary.byMeal.BREAKFAST.averageRating).toBe(3);
    expect(summary.byMeal.DINNER).toMatchObject({ count: 0, averageRating: 0 });
    expect(summary.trend).toEqual([
      { date: "2026-12-19", averageRating: 4, count: 2 },
      { date: "2026-12-20", averageRating: 3, count: 2 },
    ]);
  });

  it("returns zeros (never NaN) for an empty range", () => {
    const summary = summarizeFeedback([], { from: "2026-12-01", to: "2026-12-07" });
    expect(summary.overall.averageRating).toBe(0);
    expect(summary.trend).toEqual([]);
  });
});

async function setup(initialNow = "2026-12-20T20:00:00.000Z") {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryMealFeedbackRepository();
  const auditRepository = new InMemoryAuditRepository();
  let now = new Date(initialNow);
  const service = new MealFeedbackService(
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
    student,
    makeStudent,
    asActor: (user: { id: string }) => ({ id: user.id, role: "STUDENT" }),
    manager: { id: "550e8400-e29b-41d4-a716-446655440001", role: "MESS_MANAGER" },
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("MealFeedbackService", () => {
  it("records ratings for meals already served and rejects duplicates/future meals", async () => {
    const { service, student, asActor } = await setup();
    const created = await service.submitFeedback(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "LUNCH",
      rating: 4,
      comment: "Good",
    });
    expect(created.rating).toBe(4);

    await expect(
      service.submitFeedback(asActor(student), {
        studentId: student.id,
        date: new Date("2026-12-20T00:00:00Z"),
        mealType: "LUNCH",
        rating: 2,
        comment: null,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      service.submitFeedback(asActor(student), {
        studentId: student.id,
        date: new Date("2026-12-21T00:00:00Z"),
        mealType: "LUNCH",
        rating: 5,
        comment: null,
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("forbids rating for others and lets owners edit within 7 days only", async () => {
    const { service, student, asActor, makeStudent, setNow } = await setup();
    const other = await makeStudent("other@example.com");
    await expect(
      service.submitFeedback(asActor(student), {
        studentId: other.id,
        date: new Date("2026-12-20T00:00:00Z"),
        mealType: "DINNER",
        rating: 5,
        comment: null,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    const created = await service.submitFeedback(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-20T00:00:00Z"),
      mealType: "DINNER",
      rating: 2,
      comment: "Cold",
    });
    await expect(
      service.updateFeedback(asActor(other), created.id, { rating: 5 }),
    ).rejects.toMatchObject({
      statusCode: 403,
    });
    const edited = await service.updateFeedback(asActor(student), created.id, {
      rating: 4,
      comment: "Actually fine",
    });
    expect(edited.rating).toBe(4);

    // Eight days after the (20th) meal the edit window has closed.
    setNow(new Date("2026-12-28T20:00:00.000Z"));
    await expect(
      service.updateFeedback(asActor(student), created.id, { rating: 1 }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("scopes student lists and summarizes the default 30-day window", async () => {
    const { service, student, asActor, manager, makeStudent } = await setup();
    await service.submitFeedback(asActor(student), {
      studentId: student.id,
      date: new Date("2026-12-18T00:00:00Z"),
      mealType: "BREAKFAST",
      rating: 5,
      comment: null,
    });
    const other = await makeStudent("other@example.com");
    await service.submitFeedback(asActor(other), {
      studentId: other.id,
      date: new Date("2026-12-19T00:00:00Z"),
      mealType: "BREAKFAST",
      rating: 1,
      comment: null,
    });

    const own = await service.listFeedback(asActor(student), {
      page: 1,
      limit: 20,
      sortOrder: "desc",
    });
    expect(own.meta?.total).toBe(1);

    const summary = await service.getSummary({});
    expect(summary.from).toBe("2026-11-21");
    expect(summary.to).toBe("2026-12-20");
    expect(summary.overall).toEqual({ count: 2, averageRating: 3 });
    expect(summary.byMeal.BREAKFAST.count).toBe(2);

    const ranged = await service.getSummary({ from: "2026-12-19", to: "2026-12-19" });
    expect(ranged.overall.count).toBe(1);
    await expect(
      service.getSummary({ from: "2026-12-20", to: "2026-12-19" }),
    ).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(manager.role).toBe("MESS_MANAGER");
  });
});
