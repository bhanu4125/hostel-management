import { describe, expect, it } from "vitest";
import { buildSeedPlan, SEED_PASSWORD } from "./seed-plan.js";

const plan = buildSeedPlan();

describe("seed plan", () => {
  it("matches the Batch 2 scale: 6 roles, 3 blocks, 9 floors, 60 rooms, 150 beds", () => {
    expect(plan.roles).toHaveLength(6);
    expect(plan.blocks).toHaveLength(3);
    expect(plan.floors).toHaveLength(9);
    expect(plan.rooms).toHaveLength(60);
    expect(plan.beds).toHaveLength(150);
  });

  it("room capacities sum to the bed count and every room is unique", () => {
    const capacitySum = plan.rooms.reduce((sum, room) => sum + room.capacity, 0);
    expect(capacitySum).toBe(plan.beds.length);
    expect(new Set(plan.rooms.map((room) => room.roomNumber)).size).toBe(60);
    const bedKeys = plan.beds.map((bed) => `${bed.roomNumber}/${bed.bedNumber}`);
    expect(new Set(bedKeys).size).toBe(150);
    for (const room of plan.rooms) {
      const beds = plan.beds.filter((bed) => bed.roomNumber === room.roomNumber);
      expect(beds).toHaveLength(room.capacity);
    }
  });

  it("seeds wardens/staff plus 48 students with unique emails", () => {
    const emails = plan.users.map((user) => user.email);
    expect(new Set(emails).size).toBe(emails.length);
    expect(plan.users.filter((user) => user.role === "STUDENT")).toHaveLength(48);
    expect(plan.users.filter((user) => user.role === "WARDEN")).toHaveLength(3);
    expect(plan.users.filter((user) => user.role === "ADMIN")).toHaveLength(1);
    expect(plan.users.filter((user) => user.role === "MESS_MANAGER")).toHaveLength(1);
    expect(plan.users.filter((user) => user.role === "ACCOUNTANT")).toHaveLength(1);
  });

  it("allocates distinct beds to distinct students", () => {
    expect(plan.allocations).toHaveLength(48);
    const bedKeys = plan.allocations.map((a) => `${a.roomNumber}/${a.bedNumber}`);
    expect(new Set(bedKeys).size).toBe(48);
    expect(new Set(plan.allocations.map((a) => a.studentEmail)).size).toBe(48);
    const bedKeySet = new Set(plan.beds.map((bed) => `${bed.roomNumber}/${bed.bedNumber}`));
    for (const key of bedKeys) expect(bedKeySet.has(key)).toBe(true);
  });

  it("covers every day × meal with a menu and invoices every status", () => {
    expect(plan.menus).toHaveLength(28);
    const menuKeys = plan.menus.map((menu) => `${menu.dayOfWeek}/${menu.mealType}`);
    expect(new Set(menuKeys).size).toBe(28);
    for (const menu of plan.menus) {
      expect(menu.dayOfWeek).toBeGreaterThanOrEqual(0);
      expect(menu.dayOfWeek).toBeLessThanOrEqual(6);
      expect(menu.items.length).toBeGreaterThan(0);
    }

    expect(plan.invoices).toHaveLength(24);
    expect(new Set(plan.invoices.map((invoice) => invoice.status))).toEqual(
      new Set(["PAID", "UNPAID", "PARTIALLY_PAID", "OVERDUE"]),
    );
    for (const invoice of plan.invoices) {
      if (invoice.status === "PAID") expect(invoice.paidAmount).toBe(invoice.amount);
      if (invoice.status === "PARTIALLY_PAID") {
        expect(invoice.paidAmount).toBeGreaterThan(0);
        expect(invoice.paidAmount).toBeLessThan(invoice.amount);
      }
      if (invoice.status === "UNPAID" || invoice.status === "OVERDUE") {
        expect(invoice.paidAmount).toBe(0);
      }
    }
  });

  it("uses a password that satisfies the shared password policy inputs", () => {
    expect(SEED_PASSWORD.length).toBeGreaterThanOrEqual(10);
    expect(/[a-z]/.test(SEED_PASSWORD)).toBe(true);
    expect(/[A-Z]/.test(SEED_PASSWORD)).toBe(true);
    expect(/[0-9]/.test(SEED_PASSWORD)).toBe(true);
    expect(/[^A-Za-z0-9]/.test(SEED_PASSWORD)).toBe(true);
  });
});
