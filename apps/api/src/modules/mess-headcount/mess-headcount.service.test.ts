import { describe, expect, it } from "vitest";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { AllocationRecord } from "../allocations/allocations.types.js";
import type { GatePassesRepository } from "../gatepasses/gatepasses.repository.js";
import type { GatePassRecord } from "../gatepasses/gatepasses.types.js";
import { InMemoryMealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { InMemoryMessMenusRepository } from "../mess-menus/mess-menus.repository.js";
import { computeForecast } from "./mess-headcount.forecast.js";
import { InMemoryMessHeadcountRepository } from "./mess-headcount.repository.js";
import { MessHeadcountService } from "./mess-headcount.service.js";
import type { HeadcountSnapshot } from "./mess-headcount.types.js";

describe("computeForecast", () => {
  const snapshot: HeadcountSnapshot = {
    activeStudentIds: ["s1", "s2", "s3", "s4", "s5"],
    leaveStudentIds: ["s2", "s2", "outsider"],
    optOutStudentIdsByMeal: {
      BREAKFAST: ["s3", "s3"],
      LUNCH: ["s2", "s4"], // s2 is on leave — must not double-subtract
      SNACKS: [],
      DINNER: ["s1", "s2", "s3", "s4", "s5", "s6", "outsider"],
    },
    menuByMeal: {
      BREAKFAST: { items: "Idli", menuId: "m1" },
      LUNCH: null,
      SNACKS: null,
      DINNER: { items: "Soup", menuId: "m4" },
    },
  };

  it("subtracts leave once, then per-meal opt-outs, flooring at zero", () => {
    const forecast = computeForecast("2026-12-20", snapshot, new Date("2026-12-19T10:00:00Z"));
    expect(forecast.activeResidents).toBe(5);
    expect(forecast.onLeaveCount).toBe(1); // s2 (deduped, outsider ignored)
    const byMeal = Object.fromEntries(forecast.meals.map((m) => [m.mealType, m]));
    // 5 residents − 1 on leave − 1 breakfast opt-out (s3) = 3.
    expect(byMeal["BREAKFAST"]).toMatchObject({
      expectedCount: 3,
      optOutCount: 1,
      menuItems: "Idli",
    });
    // Lunch: s2 already on leave, so only s4 subtracts → 3.
    expect(byMeal["LUNCH"]).toMatchObject({ expectedCount: 3, optOutCount: 1, menuItems: null });
    expect(byMeal["SNACKS"]).toMatchObject({ expectedCount: 4, optOutCount: 0 });
    // Dinner: everyone present opted out → 0 (never negative).
    expect(byMeal["DINNER"]).toMatchObject({ expectedCount: 0, optOutCount: 4 });
  });

  it("handles an empty hostel", () => {
    const empty: HeadcountSnapshot = {
      activeStudentIds: [],
      leaveStudentIds: [],
      optOutStudentIdsByMeal: { BREAKFAST: [], LUNCH: [], SNACKS: [], DINNER: [] },
      menuByMeal: { BREAKFAST: null, LUNCH: null, SNACKS: null, DINNER: null },
    };
    const forecast = computeForecast("2026-12-20", empty);
    expect(forecast.meals.every((m) => m.expectedCount === 0)).toBe(true);
  });
});

async function setup() {
  const optOuts = new InMemoryMealOptOutsRepository();
  const menus = new InMemoryMessMenusRepository();
  await menus.create({
    dayOfWeek: 0, // Sunday 2026-12-20
    mealType: "BREAKFAST",
    items: "Sunday special",
  });
  await optOuts.create({
    studentId: "s3",
    date: new Date("2026-12-20T00:00:00Z"),
    mealType: "BREAKFAST",
    reason: null,
  });

  const allocations = {
    list: async () => ({
      allocations: (["s1", "s2", "s3", "s4"] as const).map(
        (studentId, i) =>
          ({
            id: `alloc-${i}`,
            studentId,
            bedId: `bed-${i}`,
            status: "ACTIVE",
          }) as AllocationRecord,
      ),
      total: 4,
    }),
  } as unknown as AllocationsRepository;

  const gatePass = (id: string, studentId: string): GatePassRecord =>
    ({
      id,
      studentId,
      type: "OVERNIGHT",
      reason: "Leave",
      destination: null,
      exitAt: new Date("2026-12-19T18:00:00Z"),
      expectedReturnAt: new Date("2026-12-21T09:00:00Z"),
      actualReturnAt: null,
      status: "APPROVED",
    }) as GatePassRecord;

  const gatePasses = {
    list: async (query: { status?: string }) => ({
      passes: query.status === "APPROVED" ? [gatePass("gp-1", "s2")] : [],
      total: query.status === "APPROVED" ? 1 : 0,
    }),
  } as unknown as GatePassesRepository;

  const repository = new InMemoryMessHeadcountRepository(allocations, gatePasses, optOuts, menus);
  const service = new MessHeadcountService(repository, () => new Date("2026-12-19T20:00:00Z"));
  return { service };
}

describe("MessHeadcountService", () => {
  it("forecasts the day from residents − leave − opt-outs with menu attached", async () => {
    const { service } = await setup();
    const forecast = await service.getForecast("2026-12-20");
    expect(forecast.date).toBe("2026-12-20");
    expect(forecast.activeResidents).toBe(4);
    expect(forecast.onLeaveCount).toBe(1);
    const breakfast = forecast.meals.find((m) => m.mealType === "BREAKFAST");
    expect(breakfast).toMatchObject({
      expectedCount: 2,
      optOutCount: 1,
      menuItems: "Sunday special",
    });
    // Other meals: 4 − 1 leave = 3 (no opt-outs recorded).
    expect(forecast.meals.find((m) => m.mealType === "LUNCH")?.expectedCount).toBe(3);
  });

  it("rejects malformed dates", async () => {
    const { service } = await setup();
    await expect(service.getForecast("20-12-2026")).rejects.toMatchObject({ statusCode: 422 });
  });
});
