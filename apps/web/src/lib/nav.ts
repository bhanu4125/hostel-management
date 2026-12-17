import { hasPermission, type Permission, type Role } from "@hms/shared";

export interface NavItem {
  label: string;
  href: string;
  permission: Permission;
}

/**
 * Sidebar destinations and the permission each requires. Visibility is
 * derived from the shared RBAC matrix — the same source the API enforces —
 * so a nav entry only appears for roles that may actually call its API.
 * (`/dashboard/rooms` etc. land with their feature phases; the shell and
 * guards are ready for them.)
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Dashboard", href: "/dashboard", permission: "dashboard:read" },
  { label: "Executive", href: "/dashboard/executive", permission: "analytics:read" },
  { label: "My Sessions", href: "/dashboard/sessions", permission: "dashboard:read" },
  { label: "Users", href: "/dashboard/users", permission: "users:read" },
  { label: "Rooms", href: "/dashboard/rooms", permission: "rooms:read" },
  { label: "Occupancy", href: "/dashboard/occupancy", permission: "occupancy:read" },
  { label: "Allocations", href: "/dashboard/allocations", permission: "allocations:read" },
  { label: "Gate Passes", href: "/dashboard/gate-passes", permission: "gatepasses:read" },
  {
    label: "Security Gate",
    href: "/dashboard/gate-passes/security",
    permission: "gatepasses:verify",
  },
  { label: "Mess", href: "/dashboard/mess", permission: "mess-menus:read" },
  { label: "Complaints", href: "/dashboard/complaints", permission: "complaints:read" },
  { label: "Fees", href: "/dashboard/fees", permission: "fee-invoices:read" },
  { label: "Visitors", href: "/dashboard/visitors", permission: "visitors:read" },
  { label: "Night Roll-Call", href: "/dashboard/rollcall", permission: "attendance:read" },
  { label: "Notices", href: "/dashboard/notices", permission: "notices:read" },
  { label: "Gallery", href: "/dashboard/gallery", permission: "files:read" },
  { label: "API Reference", href: "/dashboard/api-docs", permission: "dashboard:read" },
  { label: "Audit Logs", href: "/dashboard/audit-logs", permission: "audit-logs:read" },
];

export function visibleNavItems(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => hasPermission(role, item.permission));
}
