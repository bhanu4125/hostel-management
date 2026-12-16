import { evaluateSla } from "../complaints/complaints.sla.js";
import type { ComplaintPriority } from "../complaints/complaints.types.js";
import { effectiveStatus } from "../fee-invoices/fee-invoices.policy.js";
import { computeForecast } from "../mess-headcount/mess-headcount.forecast.js";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import { buildHeatmap } from "../occupancy/occupancy.aggregate.js";
import type {
  ComplaintSnapshotRow,
  ComplaintStats,
  ExecutiveOverview,
  FeeStats,
  InvoiceSnapshotRow,
  MessTrendPoint,
} from "./executive-analytics.types.js";

/**
 * Pure executive aggregation over a flat snapshot. Money stays in integer
 * minor units; rates are rounded to 3 decimals (0 when the denominator is
 * empty, never NaN).
 */
function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function computeFeeStats(invoices: readonly InvoiceSnapshotRow[], now: Date): FeeStats {
  let invoicedMinor = 0;
  let collectedMinor = 0;
  let overdueCount = 0;
  let overdueMinor = 0;
  const byStatus: FeeStats["byStatus"] = {
    UNPAID: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    OVERDUE: 0,
    CANCELLED: 0,
  };

  for (const invoice of invoices) {
    const amountMinor = invoice.rentMinor + invoice.messMinor - invoice.rebateMinor;
    const totalDue = amountMinor + invoice.lateFineMinor;
    const eff = effectiveStatus({ status: invoice.status, dueDate: invoice.dueDate }, now);
    byStatus[eff] += 1;
    if (invoice.status === "CANCELLED") continue;
    invoicedMinor += totalDue;
    collectedMinor += invoice.paidMinor;
    if (eff === "OVERDUE") {
      overdueCount += 1;
      overdueMinor += Math.max(totalDue - invoice.paidMinor, 0);
    }
  }

  return {
    invoicedMinor,
    collectedMinor,
    outstandingMinor: Math.max(invoicedMinor - collectedMinor, 0),
    collectionRate: invoicedMinor > 0 ? round3(collectedMinor / invoicedMinor) : 0,
    overdueCount,
    overdueMinor,
    byStatus,
  };
}

const TERMINAL = new Set(["RESOLVED", "CLOSED"]);

export function computeComplaintStats(
  complaints: readonly ComplaintSnapshotRow[],
  now: Date,
): ComplaintStats {
  const byPriority: Record<ComplaintPriority, number> = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    URGENT: 0,
  };
  let openCount = 0;
  let breachedCount = 0;
  let resolvedCount = 0;
  let resolutionHoursSum = 0;

  for (const complaint of complaints) {
    byPriority[complaint.priority] += 1;
    if (!TERMINAL.has(complaint.status)) {
      openCount += 1;
      if (evaluateSla(complaint, now).isBreached) breachedCount += 1;
    } else if (complaint.resolvedAt) {
      resolvedCount += 1;
      resolutionHoursSum +=
        (complaint.resolvedAt.getTime() - complaint.createdAt.getTime()) / 3_600_000;
    }
  }

  return {
    total: complaints.length,
    openCount,
    breachedCount,
    resolvedCount,
    avgResolutionHours:
      resolvedCount > 0 ? Math.round((resolutionHoursSum / resolvedCount) * 10) / 10 : 0,
    byPriority,
  };
}

export function computeMessTrend(
  days: readonly { date: string; snapshot: Parameters<typeof computeForecast>[1] }[],
  now: Date,
): MessTrendPoint[] {
  return days.map(({ date, snapshot }) => {
    const forecast = computeForecast(date, snapshot, now);
    const byMeal = { BREAKFAST: 0, LUNCH: 0, SNACKS: 0, DINNER: 0 } as Record<MealType, number>;
    let totalExpected = 0;
    for (const meal of forecast.meals) {
      byMeal[meal.mealType] = meal.expectedCount;
      totalExpected += meal.expectedCount;
    }
    return { date, totalExpected, byMeal };
  });
}

export function buildOverview(
  snapshot: {
    occupancy: Parameters<typeof buildHeatmap>[0];
    invoices: InvoiceSnapshotRow[];
    complaints: ComplaintSnapshotRow[];
    messDays: { date: string; snapshot: Parameters<typeof computeForecast>[1] }[];
  },
  windowDays: number,
  now: Date,
): ExecutiveOverview {
  const heatmap = buildHeatmap(snapshot.occupancy, now);
  return {
    generatedAt: now.toISOString(),
    windowDays,
    occupancy: heatmap.totals,
    fees: computeFeeStats(snapshot.invoices, now),
    complaints: computeComplaintStats(snapshot.complaints, now),
    messTrend: computeMessTrend(snapshot.messDays, now),
  };
}
