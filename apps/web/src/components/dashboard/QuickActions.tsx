"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ClipboardList,
  FileText,
  Megaphone,
  Receipt,
  ShieldCheck,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { hasPermission, type Permission, type Role } from "@hms/shared";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

interface QuickAction {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: Permission;
}

const ACTIONS: QuickAction[] = [
  { label: "Allocate bed", href: "/dashboard/allocations", icon: UserCheck, permission: "allocations:create" },
  { label: "New gate pass", href: "/dashboard/gate-passes", icon: Ticket, permission: "gatepasses:create" },
  { label: "Publish notice", href: "/dashboard/notices", icon: Megaphone, permission: "notices:create" },
  { label: "Record payment", href: "/dashboard/fees", icon: Receipt, permission: "fee-invoices:record-payment" },
  { label: "Raise complaint", href: "/dashboard/complaints", icon: Wrench, permission: "complaints:create" },
  { label: "Night roll-call", href: "/dashboard/rollcall", icon: ClipboardList, permission: "attendance:create" },
  { label: "Manage users", href: "/dashboard/users", icon: Users, permission: "users:update" },
  { label: "Edit mess menu", href: "/dashboard/mess/manage", icon: UtensilsCrossed, permission: "mess-menus:create" },
  { label: "New invoice", href: "/dashboard/fees", icon: FileText, permission: "fee-invoices:create" },
  { label: "Register visitor", href: "/dashboard/visitors", icon: UserPlus, permission: "visitors:create" },
  { label: "Approve passes", href: "/dashboard/gate-passes/approvals", icon: ShieldCheck, permission: "gatepasses:approve" },
];

/** Role-filtered shortcut strip — only actions the role may actually perform. */
export function QuickActions({ role }: { role: Role }) {
  const actions = ACTIONS.filter((action) => hasPermission(role, action.permission));
  if (actions.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Quick actions</CardTitle>
          <CardDescription>Shortcuts for your role</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.label}
                href={action.href}
                className="group inline-flex items-center gap-2 rounded-md border border-hairline bg-surface px-3.5 py-2 text-sm font-medium text-ink shadow-xs transition-all duration-150 hover:border-accent/40 hover:bg-accent hover:text-white hover:shadow-md active:scale-[0.98]"
              >
                <Icon
                  aria-hidden="true"
                  className="h-4 w-4 text-accent transition-colors group-hover:text-white"
                  strokeWidth={1.75}
                />
                {action.label}
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
