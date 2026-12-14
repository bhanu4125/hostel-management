"use client";

import { hasPermission, type Permission, type Role } from "@hms/shared";
import type { AuthUser } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import type { ReactNode } from "react";

export interface AccessRequirement {
  permission?: Permission | undefined;
  roles?: readonly Role[] | undefined;
}

/**
 * Pure access check shared by the guard UI (and testable without rendering):
 * `undefined` user = still loading, `null` user = signed out.
 */
export function canAccess(
  user: AuthUser | null | undefined,
  requirement: AccessRequirement = {},
): boolean {
  if (!user) return false;
  if (requirement.roles && !requirement.roles.includes(user.role)) return false;
  if (requirement.permission && !hasPermission(user.role, requirement.permission)) {
    return false;
  }
  return true;
}

export interface RoleGuardProps extends AccessRequirement {
  /** `undefined` while the session is loading, `null` when signed out. */
  user: AuthUser | null | undefined;
  children: ReactNode;
}

/**
 * Client-side route guard mirroring the API's RBAC: loading state, a
 * sign-in prompt for anonymous visitors, and a 403-style message for
 * signed-in users lacking the permission/role. (The API remains the
 * authority — this only shapes what the shell reveals.)
 */
export function RoleGuard({ user, permission, roles, children }: RoleGuardProps) {
  if (user === undefined) {
    return (
      <p role="status" className="py-10 text-center text-sm text-ink-muted">
        Checking your session…
      </p>
    );
  }

  if (user === null) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="font-serif text-3xl font-semibold">Sign in required</h1>
        <p className="mt-3 text-sm text-ink-muted">This area is for signed-in hostel members.</p>
        <div className="mt-6">
          <Button onClick={() => (window.location.href = "/login")}>Go to sign in</Button>
        </div>
      </main>
    );
  }

  if (!canAccess(user, { permission, roles })) {
    return (
      <main className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="font-serif text-3xl font-semibold">Not permitted</h1>
        <p className="mt-3 text-sm text-ink-muted">
          Your role ({user.role}) cannot access this area
          {permission ? ` — it requires the ${permission} permission` : ""}. If you believe this is
          a mistake, contact the warden.
        </p>
      </main>
    );
  }

  return <>{children}</>;
}
