import type { PrismaClient } from "@prisma/client";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { GatePassesRepository } from "../gatepasses/gatepasses.repository.js";
import type { MealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { MessMenusRepository } from "../mess-menus/mess-menus.repository.js";
import { resolveDayMenu } from "../mess-menus/mess-menus.schedule.js";
import { MEAL_TYPES, type MealType } from "../mess-menus/mess-menus.types.js";
import type { HeadcountSnapshot } from "./mess-headcount.types.js";

/**
 * Snapshot port: one day's raw inputs (residents, approved leaves, opt-outs,
 * resolved menu). The Prisma adapter queries each table directly; the
 * in-memory adapter composes the sibling module repositories.
 */
export interface MessHeadcountRepository {
  getSnapshot(date: Date): Promise<HeadcountSnapshot>;
}

const SCAN_LIMIT = 10_000;

function emptyMenuByMeal(): HeadcountSnapshot["menuByMeal"] {
  return { BREAKFAST: null, LUNCH: null, SNACKS: null, DINNER: null };
}

function emptyOptOuts(): HeadcountSnapshot["optOutStudentIdsByMeal"] {
  return { BREAKFAST: [], LUNCH: [], SNACKS: [], DINNER: [] };
}

function coversDate(exitAt: Date, expectedReturnAt: Date, date: Date): boolean {
  const key = dateOnly(date).getTime();
  return dateOnly(exitAt).getTime() <= key && key <= dateOnly(expectedReturnAt).getTime();
}

export class InMemoryMessHeadcountRepository implements MessHeadcountRepository {
  constructor(
    private readonly allocations: AllocationsRepository,
    private readonly gatePasses: GatePassesRepository,
    private readonly optOuts: MealOptOutsRepository,
    private readonly menus: MessMenusRepository,
  ) {}

  async getSnapshot(date: Date): Promise<HeadcountSnapshot> {
    const [active, approved, used, dayOptOuts, activeMenus] = await Promise.all([
      this.allocations.list({ page: 1, limit: SCAN_LIMIT, status: "ACTIVE" }),
      this.gatePasses.list({ page: 1, limit: SCAN_LIMIT, status: "APPROVED" }),
      this.gatePasses.list({ page: 1, limit: SCAN_LIMIT, status: "USED" }),
      this.optOuts.listByDate(dateOnly(date)),
      this.menus.listAllActive(),
    ]);

    const leaveStudentIds = [...approved.passes, ...used.passes]
      .filter((pass) => coversDate(pass.exitAt, pass.expectedReturnAt, date))
      .map((pass) => pass.studentId);

    const optOutStudentIdsByMeal = emptyOptOuts();
    for (const optOut of dayOptOuts) {
      optOutStudentIdsByMeal[optOut.mealType].push(optOut.studentId);
    }

    const resolved = resolveDayMenu(activeMenus, dateOnly(date));
    const menuByMeal = emptyMenuByMeal();
    for (const meal of resolved.meals) {
      if (meal.items !== null && meal.menuId !== null) {
        menuByMeal[meal.mealType] = { items: meal.items, menuId: meal.menuId };
      }
    }

    return {
      activeStudentIds: active.allocations.map((a) => a.studentId),
      leaveStudentIds,
      optOutStudentIdsByMeal,
      menuByMeal,
    };
  }
}

export class PrismaMessHeadcountRepository implements MessHeadcountRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSnapshot(date: Date): Promise<HeadcountSnapshot> {
    const day = dateOnly(date);
    const nextDay = new Date(day.getTime() + 86_400_000);
    const [activeAllocations, leavePasses, dayOptOuts, activeMenus] =
      await this.prisma.$transaction([
        this.prisma.allocation.findMany({
          where: { status: "ACTIVE" },
          select: { studentId: true },
        }),
        this.prisma.gatePass.findMany({
          where: {
            status: { in: ["APPROVED", "USED"] },
            exitAt: { lt: nextDay },
            expectedReturnAt: { gte: day },
          },
          select: { studentId: true },
        }),
        this.prisma.mealOptOut.findMany({
          where: { date: day },
          select: { studentId: true, mealType: true },
        }),
        this.prisma.messMenu.findMany({ where: { isActive: true } }),
      ]);

    const optOutStudentIdsByMeal = emptyOptOuts();
    for (const optOut of dayOptOuts) {
      optOutStudentIdsByMeal[optOut.mealType as MealType].push(optOut.studentId);
    }
    const resolved = resolveDayMenu(activeMenus, day);
    const menuByMeal = emptyMenuByMeal();
    for (const meal of resolved.meals) {
      if (meal.items !== null && meal.menuId !== null) {
        menuByMeal[meal.mealType] = { items: meal.items, menuId: meal.menuId };
      }
    }

    return {
      activeStudentIds: activeAllocations.map((a) => a.studentId),
      leaveStudentIds: leavePasses.map((p) => p.studentId),
      optOutStudentIdsByMeal,
      menuByMeal,
    };
  }
}

export { MEAL_TYPES };
