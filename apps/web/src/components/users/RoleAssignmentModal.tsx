"use client";

import { useEffect, useState } from "react";
import { ROLE_LABELS, ROLES, type Role } from "@hms/shared";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import type { AdminUser } from "./UsersAdmin";

export interface RoleAssignmentModalProps {
  user: AdminUser | null;
  onClose: () => void;
  onAssign: (user: AdminUser, role: Role) => void;
}

/** Role picker for the users admin table; preselects the current role. */
export function RoleAssignmentModal({ user, onClose, onAssign }: RoleAssignmentModalProps) {
  const [role, setRole] = useState<Role>(user?.role ?? "STUDENT");

  useEffect(() => {
    if (user) {
      setRole(user.role);
    }
  }, [user]);

  return (
    <Modal
      open={user !== null}
      onClose={onClose}
      title="Assign role"
      description={
        user
          ? `${user.fullName} (${user.email}) currently holds ${ROLE_LABELS[user.role]}.`
          : undefined
      }
    >
      {user ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onAssign(user, role);
            onClose();
          }}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
            New role
            <select
              aria-label="New role"
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              className="h-10 rounded-sm border border-hairline bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent"
            >
              {ROLES.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {ROLE_LABELS[candidate]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Assign role</Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
