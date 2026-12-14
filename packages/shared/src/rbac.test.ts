import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  isPermission,
  isRole,
  permissionsForRole,
  rolesWithPermission,
} from "./index.js";

describe("RBAC matrix", () => {
  it("defines exactly the six hostel roles", () => {
    expect(ROLES).toEqual([
      "STUDENT",
      "WARDEN",
      "CARETAKER",
      "MESS_MANAGER",
      "ACCOUNTANT",
      "ADMIN",
    ]);
  });

  it("has no duplicate permissions and the ADMIN role holds all of them", () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    expect(permissionsForRole("ADMIN")).toEqual(ALL_PERMISSIONS);
    expect(ALL_PERMISSIONS.length).toBeGreaterThan(30);
  });

  it("only grants permissions that exist in the catalogue", () => {
    for (const role of ROLES) {
      for (const permission of ROLE_PERMISSIONS[role]) {
        expect(isPermission(permission)).toBe(true);
      }
    }
  });

  it("denies student-only boundaries to unrelated operational roles", () => {
    expect(hasPermission("STUDENT", "gatepasses:create")).toBe(true);
    expect(hasPermission("STUDENT", "users:delete")).toBe(false);
    expect(hasPermission("STUDENT", "fee-invoices:record-payment")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "fee-invoices:record-payment")).toBe(true);
    expect(hasPermission("MESS_MANAGER", "mess-menus:update")).toBe(true);
    expect(hasPermission("MESS_MANAGER", "fee-invoices:create")).toBe(false);
    expect(hasPermission("CARETAKER", "complaints:update")).toBe(true);
    expect(hasPermission("CARETAKER", "complaints:assign")).toBe(false);
    expect(hasPermission("WARDEN", "gatepasses:approve")).toBe(true);
  });

  it("supports all/any checks used by route guards", () => {
    expect(hasAllPermissions("WARDEN", ["rooms:create", "allocations:create"])).toBe(true);
    expect(hasAllPermissions("WARDEN", ["rooms:create", "users:delete"])).toBe(false);
    expect(hasAnyPermission("STUDENT", ["users:delete", "dashboard:read"])).toBe(true);
    expect(hasAnyPermission("STUDENT", [])).toBe(false);
  });

  it("inverts the matrix for permission lookup", () => {
    const approvers = rolesWithPermission("gatepasses:approve");
    expect(approvers).toContain("WARDEN");
    expect(approvers).toContain("ADMIN");
    expect(approvers).not.toContain("STUDENT");
  });

  it("type-guards reject unknown roles and permissions", () => {
    expect(isRole("WARDEN")).toBe(true);
    expect(isRole("SUPERUSER")).toBe(false);
    expect(isRole(42)).toBe(false);
    expect(isPermission("rooms:read")).toBe(true);
    expect(isPermission("rooms:teleport")).toBe(false);
  });
});
