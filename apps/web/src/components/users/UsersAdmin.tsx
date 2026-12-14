"use client";

import { useState } from "react";
import type { Role } from "@hms/shared";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { RoleBadge } from "@/components/layout/RoleBadge";
import { RoleAssignmentModal } from "./RoleAssignmentModal";

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
}

export interface UsersAdminProps {
  users: AdminUser[];
  currentUserId: string;
  isLoading?: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onAssignRole: (user: AdminUser, role: Role) => void;
  onToggleStatus: (user: AdminUser) => void;
}

/**
 * Presentational users management view: searchable table with role badges,
 * activation status, a role-assignment modal and status toggles. All data
 * fetching lives in the page container; this component is fully testable
 * with plain props. The signed-in user's own row cannot be role-changed
 * or deactivated here (the API enforces the same rule).
 */
export function UsersAdmin({
  users,
  currentUserId,
  isLoading = false,
  search,
  onSearchChange,
  onAssignRole,
  onToggleStatus,
}: UsersAdminProps) {
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);

  const columns: DataTableColumn<AdminUser>[] = [
    {
      key: "fullName",
      header: "User",
      sortable: true,
      render: (user) => (
        <span>
          <span className="block font-medium">{user.fullName}</span>
          <span className="block text-xs text-ink-muted">{user.email}</span>
        </span>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (user) => <RoleBadge role={user.role} />,
    },
    {
      key: "isActive",
      header: "Status",
      render: (user) =>
        user.isActive ? (
          <Badge tone="success">Active</Badge>
        ) : (
          <Badge tone="danger">Inactive</Badge>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (user) => {
        const isSelf = user.id === currentUserId;
        return (
          <span className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={isSelf}
              title={isSelf ? "You cannot change your own role" : undefined}
              onClick={() => setEditingUser(user)}
            >
              Assign role
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isSelf}
              title={isSelf ? "You cannot deactivate your own account" : undefined}
              onClick={() => onToggleStatus(user)}
            >
              {user.isActive ? "Deactivate" : "Activate"}
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Users</h2>
          <p className="text-sm text-ink-muted">
            Provisioning, roles and activation for every hostel account.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Search users
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Name or email…"
            className="h-10 w-64 rounded-sm border border-hairline bg-surface px-3 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
          />
        </label>
      </div>

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading users…
        </p>
      ) : (
        <DataTable
          caption="Hostel users"
          columns={columns}
          rows={users}
          rowKey={(user) => user.id}
          emptyMessage="No users match your search."
        />
      )}

      <RoleAssignmentModal
        user={editingUser}
        onClose={() => setEditingUser(null)}
        onAssign={onAssignRole}
      />
    </section>
  );
}
