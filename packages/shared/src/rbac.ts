/**
 * RBAC roles and the permission matrix shared by the API and the web app.
 *
 * Roles are the six actors in the hostel domain. Permissions are granular
 * `<resource>:<action>` strings so guards can stay declarative, e.g.
 * `require("allocations:create")`. ADMIN holds every permission by
 * construction (`ALL_PERMISSIONS`) rather than by listing each one.
 */

export const ROLES = [
  "STUDENT",
  "WARDEN",
  "CARETAKER",
  "MESS_MANAGER",
  "ACCOUNTANT",
  "ADMIN",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Student",
  WARDEN: "Warden",
  CARETAKER: "Caretaker",
  MESS_MANAGER: "Mess Manager",
  ACCOUNTANT: "Accountant",
  ADMIN: "Administrator",
};

export const PERMISSIONS = [
  "dashboard:read",
  "reports:read",
  "settings:update",
  "users:read",
  "users:create",
  "users:update",
  "users:delete",
  "blocks:read",
  "blocks:create",
  "blocks:update",
  "blocks:delete",
  "floors:read",
  "floors:create",
  "floors:update",
  "floors:delete",
  "rooms:read",
  "rooms:create",
  "rooms:update",
  "rooms:delete",
  "beds:read",
  "beds:create",
  "beds:update",
  "allocations:read",
  "allocations:create",
  "allocations:update",
  "allocations:cancel",
  "waitlist:read",
  "waitlist:create",
  "waitlist:update",
  "waitlist:delete",
  "room-swaps:read",
  "room-swaps:create",
  "room-swaps:update",
  "room-swaps:approve",
  "room-swaps:reject",
  "occupancy:read",
  "gatepasses:read",
  "gatepasses:create",
  "gatepasses:approve",
  "gatepasses:reject",
  "gatepasses:verify",
  "mess-menus:read",
  "mess-menus:create",
  "mess-menus:update",
  "meal-opt-outs:read",
  "meal-opt-outs:create",
  "meal-opt-outs:update",
  "meal-opt-outs:delete",
  "mess-headcount:read",
  "mess-feedback:read",
  "mess-feedback:create",
  "mess-feedback:update",
  "attendance:read",
  "attendance:create",
  "attendance:update",
  "notices:read",
  "notices:create",
  "notices:update",
  "notices:delete",
  "notifications:read",
  "notifications:update",
  "analytics:read",
  "complaints:read",
  "complaints:create",
  "complaints:update",
  "complaints:delete",
  "complaints:assign",
  "fee-invoices:read",
  "fee-invoices:create",
  "fee-invoices:update",
  "fee-invoices:record-payment",
  "visitors:read",
  "visitors:create",
  "visitors:update",
  "visitors:delete",
  "visitors:check-in",
  "visitors:check-out",
  "audit-logs:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ALL_PERMISSIONS: readonly Permission[] = PERMISSIONS;

/** The explicit allow-list for every non-admin role. */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: ALL_PERMISSIONS,
  WARDEN: [
    "dashboard:read",
    "reports:read",
    "users:read",
    "users:update",
    "blocks:read",
    "blocks:create",
    "blocks:update",
    "blocks:delete",
    "floors:read",
    "floors:create",
    "floors:update",
    "floors:delete",
    "rooms:read",
    "rooms:create",
    "rooms:update",
    "rooms:delete",
    "beds:read",
    "beds:create",
    "beds:update",
    "allocations:read",
    "allocations:create",
    "allocations:update",
    "allocations:cancel",
    "waitlist:read",
    "waitlist:create",
    "waitlist:update",
    "waitlist:delete",
    "room-swaps:read",
    "room-swaps:create",
    "room-swaps:update",
    "room-swaps:approve",
    "room-swaps:reject",
    "occupancy:read",
    "gatepasses:read",
    "gatepasses:approve",
    "gatepasses:reject",
    "gatepasses:verify",
    "mess-menus:read",
    "meal-opt-outs:read",
    "meal-opt-outs:update",
    "mess-headcount:read",
    "mess-feedback:read",
    "attendance:read",
    "attendance:create",
    "attendance:update",
    "notices:read",
    "notifications:read",
    "notifications:update",
    "notices:create",
    "notices:update",
    "notices:delete",
    "analytics:read",
    "complaints:read",
    "complaints:create",
    "complaints:update",
    "complaints:delete",
    "complaints:assign",
    "fee-invoices:read",
    "visitors:read",
    "visitors:create",
    "visitors:update",
    "visitors:delete",
    "visitors:check-in",
    "visitors:check-out",
    "audit-logs:read",
  ],
  CARETAKER: [
    "dashboard:read",
    "users:read",
    "blocks:read",
    "floors:read",
    "rooms:read",
    "beds:read",
    "beds:update",
    "allocations:read",
    "waitlist:read",
    "occupancy:read",
    "gatepasses:read",
    "gatepasses:verify",
    "mess-menus:read",
    "attendance:read",
    "attendance:create",
    "attendance:update",
    "notices:read",
    "notifications:read",
    "notifications:update",
    "complaints:read",
    "complaints:update",
    "visitors:read",
    "visitors:create",
    "visitors:check-in",
    "visitors:check-out",
  ],
  MESS_MANAGER: [
    "dashboard:read",
    "rooms:read",
    "mess-menus:read",
    "mess-menus:create",
    "mess-menus:update",
    "meal-opt-outs:read",
    "meal-opt-outs:update",
    "meal-opt-outs:delete",
    "mess-headcount:read",
    "mess-feedback:read",
    "notices:read",
    "notifications:read",
    "notifications:update",
    "complaints:read",
  ],
  ACCOUNTANT: [
    "dashboard:read",
    "reports:read",
    "users:read",
    "allocations:read",
    "fee-invoices:read",
    "fee-invoices:create",
    "fee-invoices:update",
    "fee-invoices:record-payment",
    "notices:read",
    "notifications:read",
    "notifications:update",
  ],
  STUDENT: [
    "dashboard:read",
    "blocks:read",
    "floors:read",
    "rooms:read",
    "allocations:read",
    "waitlist:read",
    "waitlist:create",
    "waitlist:update",
    "room-swaps:read",
    "room-swaps:create",
    "room-swaps:update",
    "occupancy:read",
    "gatepasses:read",
    "gatepasses:create",
    "mess-menus:read",
    "meal-opt-outs:read",
    "meal-opt-outs:create",
    "meal-opt-outs:update",
    "meal-opt-outs:delete",
    "mess-feedback:read",
    "mess-feedback:create",
    "mess-feedback:update",
    "notices:read",
    "notifications:read",
    "notifications:update",
    "complaints:read",
    "complaints:create",
    "complaints:update",
    "fee-invoices:read",
    "visitors:read",
    "visitors:create",
  ],
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && (PERMISSIONS as readonly string[]).includes(value);
}

export function permissionsForRole(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAllPermissions(role: Role, permissions: readonly Permission[]): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

export function hasAnyPermission(role: Role, permissions: readonly Permission[]): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}

/** Roles permitted to perform `permission` — the inverse of the matrix. */
export function rolesWithPermission(permission: Permission): Role[] {
  return ROLES.filter((role) => hasPermission(role, permission));
}
