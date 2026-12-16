import type { PrismaClient } from "@prisma/client";
import type { ComplaintsRepository } from "../complaints/complaints.repository.js";
import type { FeeInvoicesRepository } from "../fee-invoices/fee-invoices.repository.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { MessHeadcountRepository } from "../mess-headcount/mess-headcount.repository.js";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import { resolveDayMenu } from "../mess-menus/mess-menus.schedule.js";
import type { OccupancyRepository } from "../occupancy/occupancy.repository.js";
import type { AnalyticsSnapshot } from "./executive-analytics.types.js";

/**
 * Snapshot port for executive analytics: occupancy inventory, invoice
 * ledger rows, complaint rows, and per-day headcount inputs across the
 * window. Aggregation itself is pure (`executive-analytics.aggregate.ts`).
 */
export interface ExecutiveAnalyticsRepository {
  getSnapshot(from: Date, toExclusive: Date): Promise<AnalyticsSnapshot>;
}

const SCAN_LIMIT = 10_000;

function eachDay(from: Date, toExclusive: Date): Date[] {
  const days: Date[] = [];
  for (let t = dateOnly(from).getTime(); t < toExclusive.getTime(); t += 86_400_000) {
    days.push(new Date(t));
  }
  return days;
}

export class InMemoryExecutiveAnalyticsRepository implements ExecutiveAnalyticsRepository {
  constructor(
    private readonly occupancy: OccupancyRepository,
    private readonly invoices: FeeInvoicesRepository,
    private readonly complaints: ComplaintsRepository,
    private readonly headcount: MessHeadcountRepository,
  ) {}

  async getSnapshot(from: Date, toExclusive: Date): Promise<AnalyticsSnapshot> {
    const [occupancy, invoiceResult, complaintResult] = await Promise.all([
      this.occupancy.getSnapshot(),
      this.invoices.list({ page: 1, limit: SCAN_LIMIT }),
      this.complaints.list({ page: 1, limit: SCAN_LIMIT }),
    ]);
    const messDays = [];
    for (const day of eachDay(from, toExclusive)) {
      messDays.push({
        date: day.toISOString().slice(0, 10),
        snapshot: await this.headcount.getSnapshot(day),
      });
    }
    return {
      occupancy,
      invoices: invoiceResult.invoices.map((i) => ({
        rentMinor: i.rentMinor,
        messMinor: i.messMinor,
        rebateMinor: i.rebateMinor,
        lateFineMinor: i.lateFineMinor,
        paidMinor: i.paidMinor,
        dueDate: i.dueDate,
        status: i.status,
      })),
      complaints: complaintResult.complaints.map((c) => ({
        priority: c.priority,
        status: c.status,
        createdAt: c.createdAt,
        resolvedAt: c.resolvedAt,
        slaDueAt: c.slaDueAt,
      })),
      messDays,
    };
  }
}

export class PrismaExecutiveAnalyticsRepository implements ExecutiveAnalyticsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSnapshot(from: Date, toExclusive: Date): Promise<AnalyticsSnapshot> {
    const windowStart = dateOnly(from);
    const windowEnd = dateOnly(toExclusive);
    const [
      blocks,
      floors,
      rooms,
      beds,
      activeAllocations,
      invoices,
      complaints,
      leavePasses,
      optOuts,
      activeMenus,
    ] = await this.prisma.$transaction([
      this.prisma.block.findMany({ select: { id: true, name: true, isActive: true } }),
      this.prisma.floor.findMany({
        select: { id: true, blockId: true, floorNumber: true, name: true, isActive: true },
      }),
      this.prisma.room.findMany({
        select: {
          id: true,
          floorId: true,
          roomNumber: true,
          category: true,
          acType: true,
          capacity: true,
          isActive: true,
        },
      }),
      this.prisma.bed.findMany(),
      this.prisma.allocation.findMany({
        where: { status: "ACTIVE" },
        select: { bedId: true, studentId: true },
      }),
      this.prisma.feeInvoice.findMany({
        select: {
          rentMinor: true,
          messMinor: true,
          rebateMinor: true,
          lateFineMinor: true,
          paidAmount: true,
          dueDate: true,
          status: true,
        },
      }),
      this.prisma.complaint.findMany({
        select: { priority: true, status: true, createdAt: true, resolvedAt: true, slaDueAt: true },
      }),
      this.prisma.gatePass.findMany({
        where: {
          status: { in: ["APPROVED", "USED"] },
          exitAt: { lt: windowEnd },
          expectedReturnAt: { gte: windowStart },
        },
        select: { studentId: true, exitAt: true, expectedReturnAt: true },
      }),
      this.prisma.mealOptOut.findMany({
        where: { date: { gte: windowStart, lt: windowEnd } },
        select: { studentId: true, date: true, mealType: true },
      }),
      this.prisma.messMenu.findMany({ where: { isActive: true } }),
    ]);

    const residentIds = [...new Set(activeAllocations.map((a) => a.studentId))];
    const messDays = eachDay(windowStart, windowEnd).map((day) => {
      const dayKey = day.toISOString().slice(0, 10);
      const leaveStudentIds = leavePasses
        .filter(
          (p) =>
            dateOnly(p.exitAt).getTime() <= day.getTime() &&
            day.getTime() <= dateOnly(p.expectedReturnAt).getTime(),
        )
        .map((p) => p.studentId);
      const optOutStudentIdsByMeal: Record<MealType, string[]> = {
        BREAKFAST: [],
        LUNCH: [],
        SNACKS: [],
        DINNER: [],
      };
      for (const optOut of optOuts) {
        if (optOut.date.toISOString().slice(0, 10) === dayKey) {
          optOutStudentIdsByMeal[optOut.mealType as MealType].push(optOut.studentId);
        }
      }
      const resolved = resolveDayMenu(activeMenus, day);
      const menuByMeal: AnalyticsSnapshot["messDays"][number]["snapshot"]["menuByMeal"] = {
        BREAKFAST: null,
        LUNCH: null,
        SNACKS: null,
        DINNER: null,
      };
      for (const meal of resolved.meals) {
        if (meal.items !== null && meal.menuId !== null) {
          menuByMeal[meal.mealType] = { items: meal.items, menuId: meal.menuId };
        }
      }
      return {
        date: dayKey,
        snapshot: {
          activeStudentIds: residentIds,
          leaveStudentIds,
          optOutStudentIdsByMeal,
          menuByMeal,
        },
      };
    });

    return {
      occupancy: { blocks, floors, rooms, beds, activeAllocations },
      invoices: invoices.map((i) => ({
        rentMinor: i.rentMinor,
        messMinor: i.messMinor,
        rebateMinor: i.rebateMinor,
        lateFineMinor: i.lateFineMinor,
        paidMinor: Math.round(Number(i.paidAmount) * 100),
        dueDate: i.dueDate,
        status: i.status,
      })),
      complaints,
      messDays,
    };
  }
}
