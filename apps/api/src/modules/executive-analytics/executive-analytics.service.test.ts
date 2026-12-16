import { describe, expect, it, vi } from "vitest";
import { CacheService } from "../../cache/cache.service.js";
import { MemoryKeyValueStore } from "../../cache/redis-client.js";
import {
  computeComplaintStats,
  computeFeeStats,
  computeMessTrend,
} from "./executive-analytics.aggregate.js";
import type { ExecutiveAnalyticsRepository } from "./executive-analytics.repository.js";
import { ExecutiveAnalyticsService } from "./executive-analytics.service.js";
import type { AnalyticsSnapshot } from "./executive-analytics.types.js";

const NOW = new Date("2026-12-20T12:00:00.000Z");

describe("computeFeeStats", () => {
  it("aggregates invoiced/collected/outstanding and derives overdue", () => {
    const stats = computeFeeStats(
      [
        // Paid in full on time.
        {
          rentMinor: 100_000,
          messMinor: 20_000,
          rebateMinor: 0,
          lateFineMinor: 0,
          paidMinor: 120_000,
          dueDate: new Date("2026-12-31T00:00:00Z"),
          status: "PAID",
        },
        // Partially paid, overdue: ₹1,080 due, ₹400 paid → ₹680 outstanding + fine.
        {
          rentMinor: 100_000,
          messMinor: 20_000,
          rebateMinor: 12_000,
          lateFineMinor: 5_000,
          paidMinor: 40_000,
          dueDate: new Date("2026-12-10T00:00:00Z"),
          status: "PARTIALLY_PAID",
        },
        // Cancelled excluded from invoiced totals.
        {
          rentMinor: 50_000,
          messMinor: 0,
          rebateMinor: 0,
          lateFineMinor: 0,
          paidMinor: 0,
          dueDate: new Date("2026-12-01T00:00:00Z"),
          status: "CANCELLED",
        },
      ],
      NOW,
    );
    // Invoiced: 120000 + (108000+5000) = 233000; collected 160000.
    expect(stats.invoicedMinor).toBe(233_000);
    expect(stats.collectedMinor).toBe(160_000);
    expect(stats.outstandingMinor).toBe(73_000);
    expect(stats.collectionRate).toBe(0.687);
    expect(stats.overdueCount).toBe(1);
    expect(stats.overdueMinor).toBe(73_000);
    expect(stats.byStatus).toMatchObject({ PAID: 1, OVERDUE: 1, CANCELLED: 1 });
  });

  it("returns zero rates (never NaN) for an empty ledger", () => {
    const stats = computeFeeStats([], NOW);
    expect(stats.collectionRate).toBe(0);
    expect(stats.invoicedMinor).toBe(0);
  });
});

describe("computeComplaintStats", () => {
  it("averages resolution time and flags breached open tickets", () => {
    const created = new Date("2026-12-18T10:00:00Z");
    const stats = computeComplaintStats(
      [
        // Resolved in 8h.
        {
          priority: "URGENT",
          status: "RESOLVED",
          createdAt: created,
          resolvedAt: new Date("2026-12-18T18:00:00Z"),
          slaDueAt: null,
        },
        // Resolved (closed) in 16h.
        {
          priority: "LOW",
          status: "CLOSED",
          createdAt: created,
          resolvedAt: new Date("2026-12-19T02:00:00Z"),
          slaDueAt: null,
        },
        // Open and breached (URGENT due created+4h = 14:00 on the 18th).
        {
          priority: "URGENT",
          status: "OPEN",
          createdAt: created,
          resolvedAt: null,
          slaDueAt: null,
        },
        // Open, LOW, not breached.
        {
          priority: "LOW",
          status: "ASSIGNED",
          createdAt: created,
          resolvedAt: null,
          slaDueAt: null,
        },
      ],
      NOW,
    );
    expect(stats).toMatchObject({ total: 4, openCount: 2, breachedCount: 1, resolvedCount: 2 });
    expect(stats.avgResolutionHours).toBe(12);
    expect(stats.byPriority).toEqual({ LOW: 2, MEDIUM: 0, HIGH: 0, URGENT: 2 });
  });
});

describe("computeMessTrend", () => {
  it("sums expected diners per meal per day", () => {
    const snapshot = {
      activeStudentIds: ["s1", "s2", "s3"],
      leaveStudentIds: ["s3"],
      optOutStudentIdsByMeal: { BREAKFAST: ["s1"], LUNCH: [], SNACKS: [], DINNER: ["s1", "s2"] },
      menuByMeal: { BREAKFAST: null, LUNCH: null, SNACKS: null, DINNER: null },
    };
    const trend = computeMessTrend([{ date: "2026-12-20", snapshot }], NOW);
    expect(trend).toEqual([
      {
        date: "2026-12-20",
        totalExpected: 1 + 2 + 2 + 0,
        byMeal: { BREAKFAST: 1, LUNCH: 2, SNACKS: 2, DINNER: 0 },
      },
    ]);
  });
});

function fakeRepo(snapshot: AnalyticsSnapshot): ExecutiveAnalyticsRepository & { calls: number } {
  const repo = {
    calls: 0,
    async getSnapshot() {
      repo.calls += 1;
      return snapshot;
    },
  };
  return repo as ExecutiveAnalyticsRepository & { calls: number };
}

const EMPTY_SNAPSHOT: AnalyticsSnapshot = {
  occupancy: { blocks: [], floors: [], rooms: [], beds: [], activeAllocations: [] },
  invoices: [],
  complaints: [],
  messDays: [],
};

describe("ExecutiveAnalyticsService caching", () => {
  it("caches per window size and busts on refresh", async () => {
    const repository = fakeRepo(EMPTY_SNAPSHOT);
    const service = new ExecutiveAnalyticsService(
      repository,
      new CacheService(new MemoryKeyValueStore()),
      () => new Date(NOW.getTime()),
    );

    const first = await service.getOverview(7);
    const second = await service.getOverview(7);
    expect(second).toEqual(first);
    expect(repository.calls).toBe(1);

    await service.getOverview(7, { refresh: true });
    expect(repository.calls).toBe(2);

    // Different window → different cache key.
    await service.getOverview(30);
    expect(repository.calls).toBe(3);
  });

  it("builds the full overview shape from a snapshot", async () => {
    const snapshot: AnalyticsSnapshot = {
      ...EMPTY_SNAPSHOT,
      invoices: [
        {
          rentMinor: 100_000,
          messMinor: 20_000,
          rebateMinor: 0,
          lateFineMinor: 0,
          paidMinor: 120_000,
          dueDate: new Date("2026-12-31T00:00:00Z"),
          status: "PAID",
        },
      ],
      messDays: [
        {
          date: "2026-12-20",
          snapshot: {
            activeStudentIds: ["s1"],
            leaveStudentIds: [],
            optOutStudentIdsByMeal: { BREAKFAST: [], LUNCH: [], SNACKS: [], DINNER: [] },
            menuByMeal: { BREAKFAST: null, LUNCH: null, SNACKS: null, DINNER: null },
          },
        },
      ],
    };
    const getSnapshot = vi.fn(async () => snapshot);
    const service = new ExecutiveAnalyticsService(
      { getSnapshot },
      new CacheService(new MemoryKeyValueStore()),
      () => new Date(NOW.getTime()),
    );
    const overview = await service.getOverview(7);
    expect(overview.windowDays).toBe(7);
    expect(overview.fees.collectionRate).toBe(1);
    expect(overview.messTrend[0]?.totalExpected).toBe(4);
    expect(getSnapshot).toHaveBeenCalledTimes(1);
  });
});
