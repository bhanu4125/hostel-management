"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { AuditTrail } from "@/components/audit/AuditTrail";
import type { AuditEntryView, AuditFilters } from "@/components/audit/audit-types";

interface UserRow {
  id: string;
  fullName: string;
  email: string;
}

const PAGE_SIZE = 25;

/** Audit trail container: debounced text filters, paginated entries, actor labels. */
export default function AuditLogsPage() {
  const [filters, setFilters] = useState<AuditFilters>({
    entity: "",
    entityId: "",
    actorId: "",
    action: "",
    from: "",
    to: "",
  });
  const [debounced, setDebounced] = useState(filters);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(filters);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters]);

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const entriesQuery = useQuery<AuditEntryView[]>({
    queryKey: ["audit-logs", debounced, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (debounced.entity) params.set("entity", debounced.entity);
      if (debounced.entityId) params.set("entityId", debounced.entityId);
      if (debounced.actorId) params.set("actorId", debounced.actorId);
      if (debounced.action) params.set("action", debounced.action);
      if (debounced.from) params.set("from", new Date(debounced.from).toISOString());
      if (debounced.to) params.set("to", new Date(debounced.to).toISOString());
      return apiClient.get<AuditEntryView[]>(`/audit-logs?${params.toString()}`);
    },
    enabled: me !== undefined,
  });

  const usersQuery = useQuery<UserRow[]>({
    queryKey: ["audit-actors"],
    queryFn: () => apiClient.get<UserRow[]>("/users?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const labelById = new Map(
    (usersQuery.data ?? []).map((u) => [u.id, `${u.fullName} (${u.email})`]),
  );
  const entries = (entriesQuery.data ?? []).map((entry) => ({
    ...entry,
    actorLabel: entry.actorId ? (labelById.get(entry.actorId) ?? entry.actorId) : undefined,
  }));

  return (
    <RoleGuard user={me} permission="audit-logs:read">
      {entriesQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the audit trail.
        </p>
      ) : (
        <AuditTrail
          entries={entries}
          filters={filters}
          page={page}
          hasNextPage={(entriesQuery.data?.length ?? 0) >= PAGE_SIZE}
          isLoading={entriesQuery.isLoading}
          onFiltersChange={setFilters}
          onPageChange={setPage}
        />
      )}
    </RoleGuard>
  );
}
