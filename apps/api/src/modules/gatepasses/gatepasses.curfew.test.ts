import { describe, expect, it } from "vitest";
import { CurfewService } from "./gatepasses.curfew-service.js";
import { detectCurfewAlerts } from "./gatepasses.curfew.js";
import { InMemoryGatePassesRepository } from "./gatepasses.repository.js";
import type { GatePassRecord } from "./gatepasses.types.js";

const NOW = new Date("2026-12-16T22:00:00.000Z");

function makePass(overrides: Partial<GatePassRecord>): GatePassRecord {
  return {
    id: "pass-1",
    studentId: "stu-1",
    type: "OVERNIGHT",
    reason: "Visit",
    destination: null,
    exitAt: new Date("2026-12-16T09:00:00Z"),
    expectedReturnAt: new Date("2026-12-16T21:00:00Z"),
    actualReturnAt: null,
    status: "APPROVED",
    approvedById: "warden-1",
    approvedAt: new Date("2026-12-15T10:00:00Z"),
    approvalRemarks: null,
    rejectionReason: null,
    checkedOutAt: new Date("2026-12-16T09:05:00Z"),
    checkedOutById: "security-1",
    checkedInById: null,
    createdAt: new Date("2026-12-15T09:00:00Z"),
    updatedAt: new Date("2026-12-16T09:05:00Z"),
    ...overrides,
  };
}

describe("detectCurfewAlerts", () => {
  it("flags students still out past their expected return", () => {
    const { active, lateReturns } = detectCurfewAlerts([makePass({})], NOW);
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({ kind: "OUT_OVERDUE", overdueMinutes: 60 });
    expect(lateReturns).toHaveLength(0);
  });

  it("flags approved passes that were never used after the window lapses", () => {
    const { active } = detectCurfewAlerts([makePass({ checkedOutAt: null })], NOW);
    expect(active[0]).toMatchObject({ kind: "EXPIRED_UNUSED", overdueMinutes: 60 });
  });

  it("does not flag passes still within their window or already returned", () => {
    const future = makePass({
      id: "future",
      expectedReturnAt: new Date("2026-12-16T23:30:00Z"),
    });
    const returned = makePass({
      id: "returned",
      status: "USED",
      actualReturnAt: new Date("2026-12-16T20:30:00Z"),
    });
    const pending = makePass({ id: "pending", status: "PENDING", checkedOutAt: null });
    const { active, lateReturns } = detectCurfewAlerts([future, returned, pending], NOW);
    expect(active).toHaveLength(0);
    expect(lateReturns).toHaveLength(0);
  });

  it("flags late returns within the look-back window only", () => {
    const late = makePass({
      id: "late",
      status: "USED",
      actualReturnAt: new Date("2026-12-16T23:05:00Z"),
    });
    const oldLate = makePass({
      id: "old-late",
      status: "USED",
      expectedReturnAt: new Date("2026-12-01T21:00:00Z"),
      actualReturnAt: new Date("2026-12-01T23:00:00Z"),
    });
    const { lateReturns } = detectCurfewAlerts([late, oldLate], NOW, { lateWindowHours: 24 });
    expect(lateReturns).toHaveLength(1);
    expect(lateReturns[0]).toMatchObject({ kind: "LATE_RETURN", overdueMinutes: 125 });
  });

  it("applies the grace period before flagging", () => {
    const justLate = makePass({
      id: "grace-case",
      expectedReturnAt: new Date("2026-12-16T21:45:00Z"),
    });
    expect(detectCurfewAlerts([justLate], NOW, { graceMinutes: 30 }).active).toHaveLength(0);
    const flagged = detectCurfewAlerts([justLate], NOW, { graceMinutes: 0 });
    expect(flagged.active[0]?.overdueMinutes).toBe(15);
  });

  it("sorts out-overdue students by severity (most overdue first)", () => {
    const recent = makePass({ id: "recent", expectedReturnAt: new Date("2026-12-16T21:30:00Z") });
    const veryLate = makePass({
      id: "very-late",
      expectedReturnAt: new Date("2026-12-16T18:00:00Z"),
    });
    const { active } = detectCurfewAlerts([recent, veryLate], NOW);
    expect(active.map((a) => a.passId)).toEqual(["very-late", "recent"]);
  });
});

describe("CurfewService.getActiveAlerts", () => {
  async function setup() {
    const repository = new InMemoryGatePassesRepository();
    const service = new CurfewService(repository, () => new Date(NOW.getTime()));
    await repository.create({
      studentId: "stu-1",
      type: "OVERNIGHT",
      reason: "Out late",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T20:00:00Z"),
    });
    const approved = await repository.list({ page: 1, limit: 10, status: "PENDING" });
    const passId = approved.passes[0]?.id ?? "";
    await repository.update(passId, {
      status: "APPROVED",
      checkedOutAt: new Date("2026-12-16T09:05:00Z"),
    });
    await repository.create({
      studentId: "stu-2",
      type: "OVERNIGHT",
      reason: "Other student out late",
      destination: null,
      exitAt: new Date("2026-12-16T09:00:00Z"),
      expectedReturnAt: new Date("2026-12-16T20:00:00Z"),
    });
    const second = await repository.list({ page: 1, limit: 10, studentId: "stu-2" });
    await repository.update(second.passes[0]?.id ?? "", {
      status: "APPROVED",
      checkedOutAt: new Date("2026-12-16T09:05:00Z"),
    });
    return { service, repository };
  }

  it("returns active alerts for staff and scopes students to their own", async () => {
    const { service } = await setup();
    const wardenView = await service.getActiveAlerts({ id: "warden-1", role: "WARDEN" });
    expect(wardenView.active).toHaveLength(2);
    expect(wardenView.generatedAt.toISOString()).toBe("2026-12-16T22:00:00.000Z");

    const studentView = await service.getActiveAlerts({ id: "stu-1", role: "STUDENT" });
    expect(studentView.active).toHaveLength(1);
    expect(studentView.active[0]?.studentId).toBe("stu-1");
  });
});
