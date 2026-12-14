"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Role } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ApiClientError, apiClient, type AuthUser } from "@/lib/api-client";
import { UsersAdmin, type AdminUser } from "@/components/users/UsersAdmin";

/**
 * Admin users management: searchable, permission-guarded view backed by
 * the users API (PR #9). Search is debounced 300 ms; role/status mutations
 * invalidate the list query.
 */
export default function UsersAdminPage() {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });

  const usersQuery = useQuery<AdminUser[]>({
    queryKey: ["users", search],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (search) params.set("search", search);
      return apiClient.get<AdminUser[]>(`/users?${params.toString()}`);
    },
    enabled: meQuery.data !== undefined,
  });

  const invalidateUsers = () => queryClient.invalidateQueries({ queryKey: ["users"] });

  const assignRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) =>
      apiClient.patch(`/users/${userId}/role`, { role }),
    onSuccess: invalidateUsers,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (user: AdminUser) =>
      apiClient.patch(`/users/${user.id}/status`, { isActive: !user.isActive }),
    onSuccess: invalidateUsers,
  });

  const me = meQuery.data;
  return (
    <RoleGuard user={me} permission="users:read">
      {usersQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {usersQuery.error instanceof ApiClientError
            ? usersQuery.error.message
            : "Could not load users."}
        </p>
      ) : (
        <UsersAdmin
          users={usersQuery.data ?? []}
          currentUserId={me?.id ?? ""}
          isLoading={usersQuery.isLoading}
          search={searchInput}
          onSearchChange={setSearchInput}
          onAssignRole={(user, role) => assignRoleMutation.mutate({ userId: user.id, role })}
          onToggleStatus={(user) => toggleStatusMutation.mutate(user)}
        />
      )}
    </RoleGuard>
  );
}
