import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BedDouble,
  ClipboardList,
  Code2,
  History,
  Images,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  Receipt,
  ScrollText,
  ShieldCheck,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import type { NavItem } from "@/lib/nav";

/** One consistent line icon per destination (lucide, stroke-matched). */
const NAV_ICONS: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/dashboard/executive": BarChart3,
  "/dashboard/sessions": History,
  "/dashboard/users": Users,
  "/dashboard/rooms": BedDouble,
  "/dashboard/occupancy": LayoutGrid,
  "/dashboard/allocations": UserCheck,
  "/dashboard/gate-passes": Ticket,
  "/dashboard/gate-passes/security": ShieldCheck,
  "/dashboard/mess": UtensilsCrossed,
  "/dashboard/complaints": Wrench,
  "/dashboard/fees": Receipt,
  "/dashboard/visitors": UserPlus,
  "/dashboard/rollcall": ClipboardList,
  "/dashboard/notices": Megaphone,
  "/dashboard/gallery": Images,
  "/dashboard/api-docs": Code2,
  "/dashboard/audit-logs": ScrollText,
};

export function navIconFor(item: NavItem): LucideIcon {
  return NAV_ICONS[item.href] ?? LayoutDashboard;
}
