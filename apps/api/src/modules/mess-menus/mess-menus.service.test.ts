import { describe, expect, it } from "vitest";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryMessMenusRepository } from "./mess-menus.repository.js";
import {
  buildWeeklyMenu,
  findScheduleConflict,
  parseDateOnly,
  resolveDayMenu,
} from "./mess-menus.schedule.js";
import { MessMenusService } from "./mess-menus.service.js";
import type { MessMenuRecord } from "./mess-menus.types.js";

const MANAGER = { id: "550e8400-e29b-41d4-a716-446655440001", role: "MESS_MANAGER" };

function entry(overrides: Partial<MessMenuRecord>): MessMenuRecord {
  return {
    id: "menu-1",
    dayOfWeek: 1,
    mealType: "LUNCH",
    specialDate: null,
    items: "Dal, rice",
    effectiveFrom: null,
    effectiveTo: null,
    isActive: true,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...overrides,
  };
}

describe("menu schedule resolution", () => {
  it("resolves weekly entries by weekday and applies effective ranges", () => {
    const entries = [
      entry({ id: "mon-old", items: "Old Monday lunch" }),
      entry({
        id: "mon-new",
        items: "New Monday lunch",
        effectiveFrom: parseDateOnly("2026-12-01"),
        createdAt: new Date("2026-12-05T00:00:00Z"),
      }),
      entry({
        id: "tue",
        dayOfWeek: 2,
        items: "Tuesday lunch",
        effectiveTo: parseDateOnly("2026-12-31"),
      }),
    ];
    // 2026-12-07 is a Monday; the newer effectiveFrom wins.
    const monday = resolveDayMenu(entries, parseDateOnly("2026-12-07"));
    expect(monday.meals.find((m) => m.mealType === "LUNCH")?.items).toBe("New Monday lunch");
    // 2027-01-05 is a Tuesday after the range ended → no lunch.
    const expiredTuesday = resolveDayMenu(entries, parseDateOnly("2027-01-05"));
    expect(expiredTuesday.meals.find((m) => m.mealType === "LUNCH")?.items).toBeNull();
  });

  it("lets special-date entries override the weekly menu for that date only", () => {
    const entries = [
      entry({ id: "weekly", items: "Weekly lunch" }),
      entry({
        id: "special",
        specialDate: parseDateOnly("2026-12-07"),
        items: "Festive lunch",
        createdAt: new Date("2026-12-06T00:00:00Z"),
      }),
    ];
    expect(resolveDayMenu(entries, parseDateOnly("2026-12-07")).meals[1]?.items).toBe(
      "Festive lunch",
    );
    // Next Monday falls back to the weekly entry.
    expect(resolveDayMenu(entries, parseDateOnly("2026-12-14")).meals[1]?.items).toBe(
      "Weekly lunch",
    );
  });

  it("builds a 7-day weekly menu with all four meals", () => {
    const entries = [
      entry({ id: "m1", dayOfWeek: 1, mealType: "BREAKFAST", items: "Idli" }),
      entry({ id: "m2", dayOfWeek: 1, mealType: "DINNER", items: "Soup" }),
    ];
    const week = buildWeeklyMenu(entries, parseDateOnly("2026-12-06")); // Sunday
    expect(week).toHaveLength(7);
    const monday = week[1];
    expect(monday?.meals).toHaveLength(4);
    expect(monday?.meals.find((m) => m.mealType === "BREAKFAST")?.items).toBe("Idli");
    expect(monday?.meals.find((m) => m.mealType === "LUNCH")?.items).toBeNull();
  });

  it("detects schedule conflicts (weekly overlap + special-date duplicates)", () => {
    const existing = [
      entry({
        effectiveFrom: parseDateOnly("2026-12-01"),
        effectiveTo: parseDateOnly("2026-12-31"),
      }),
    ];
    const overlapping = {
      dayOfWeek: 1,
      mealType: "LUNCH" as const,
      specialDate: null,
      effectiveFrom: parseDateOnly("2026-12-15"),
      effectiveTo: null,
    };
    expect(findScheduleConflict(existing, overlapping)).not.toBeNull();
    const disjoint = {
      ...overlapping,
      effectiveFrom: parseDateOnly("2027-01-01"),
      effectiveTo: null,
    };
    expect(
      findScheduleConflict(existing, { ...disjoint, effectiveFrom: parseDateOnly("2027-01-01") }),
    ).toBeNull();

    const special = entry({ id: "s1", specialDate: parseDateOnly("2026-12-25") });
    expect(
      findScheduleConflict([special], {
        dayOfWeek: 5,
        mealType: "LUNCH",
        specialDate: parseDateOnly("2026-12-25"),
        effectiveFrom: null,
        effectiveTo: null,
      }),
    ).not.toBeNull();
  });
});

async function setup() {
  const repository = new InMemoryMessMenusRepository();
  const auditRepository = new InMemoryAuditRepository();
  const service = new MessMenusService(repository, new AuditService(auditRepository));
  return { service, repository, auditRepository };
}

describe("MessMenusService", () => {
  it("creates weekly entries, rejects overlaps, and allows disjoint successor ranges", async () => {
    const { service } = await setup();
    const created = await service.createMenu(MANAGER, {
      dayOfWeek: 1,
      mealType: "BREAKFAST",
      items: "Idli, sambar",
      effectiveFrom: parseDateOnly("2026-12-01"),
      effectiveTo: parseDateOnly("2026-12-31"),
    });
    expect(created.isActive).toBe(true);

    await expect(
      service.createMenu(MANAGER, {
        dayOfWeek: 1,
        mealType: "BREAKFAST",
        items: "Upma",
        effectiveFrom: parseDateOnly("2026-12-15"),
        effectiveTo: null,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const successor = await service.createMenu(MANAGER, {
      dayOfWeek: 1,
      mealType: "BREAKFAST",
      items: "Pongal",
      effectiveFrom: parseDateOnly("2027-01-01"),
      effectiveTo: null,
    });
    expect(successor.mealType).toBe("BREAKFAST");
  });

  it("derives weekday from specialDate and rejects inverted effective ranges", async () => {
    const { service } = await setup();
    // 2026-12-25 is a Friday (5); input dayOfWeek is ignored in favour of the date.
    const special = await service.createMenu(MANAGER, {
      dayOfWeek: 0,
      mealType: "DINNER",
      specialDate: parseDateOnly("2026-12-25"),
      items: "Festive dinner",
    });
    expect(special.dayOfWeek).toBe(5);
    const day = await service.getDayMenu("2026-12-25");
    expect(day.meals.find((m) => m.mealType === "DINNER")?.items).toBe("Festive dinner");

    await expect(
      service.createMenu(MANAGER, {
        dayOfWeek: 2,
        mealType: "LUNCH",
        items: "Bad range",
        effectiveFrom: parseDateOnly("2026-12-31"),
        effectiveTo: parseDateOnly("2026-12-01"),
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("updates, deactivates (soft delete) and frees the slot again", async () => {
    const { service, auditRepository } = await setup();
    const created = await service.createMenu(MANAGER, {
      dayOfWeek: 3,
      mealType: "SNACKS",
      items: "Samosa",
    });
    const updated = await service.updateMenu(MANAGER, created.id, { items: "Cutlets" });
    expect(updated.items).toBe("Cutlets");

    const gone = await service.deactivateMenu(MANAGER, created.id);
    expect(gone.isActive).toBe(false);
    await expect(service.deactivateMenu(MANAGER, created.id)).rejects.toMatchObject({
      statusCode: 409,
    });

    // Slot is free again after deactivation.
    const replacement = await service.createMenu(MANAGER, {
      dayOfWeek: 3,
      mealType: "SNACKS",
      items: "Pakoda",
    });
    expect(replacement.isActive).toBe(true);

    const trail = await auditRepository.list({ page: 1, limit: 10 });
    expect(trail.entries.some((e) => e.entity === "MessMenu" && e.action === "CREATE")).toBe(true);
    await expect(service.getMenu("550e8400-e29b-41d4-a716-446655440000")).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("serves weekly views through the service", async () => {
    const { service } = await setup();
    await service.createMenu(MANAGER, {
      dayOfWeek: 0,
      mealType: "BREAKFAST",
      items: "Sunday special",
    });
    const week = await service.getWeeklyMenu("2026-12-06");
    expect(week).toHaveLength(7);
    expect(week[0]?.meals[0]?.items).toBe("Sunday special");
    expect(week[1]?.meals[0]?.items).toBeNull();
  });
});
