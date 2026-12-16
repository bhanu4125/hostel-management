"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ExecutiveDashboard } from "@/components/analytics/ExecutiveDashboard";
import type { ExecutiveOverviewView } from "@/components/analytics/analytics-types";
import { apiClient, type AuthUser } from "@/lib/api-client";

/** Executive analytics container (admin/warden): cached overview with window switcher. */
export default function ExecutivePage() {
  const queryClient = useQueryClient();
  const [days, setDays] = useState(30);
  const [refreshing, setRefreshing] = useState(false);

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });

  const overviewQuery = useQuery<ExecutiveOverviewView>({
    queryKey: ["executive-overview", days],
    queryFn: () =>
      apiClient.get<ExecutiveOverviewView>(`/executive-analytics/overview?days=${days}`),
    enabled: meQuery.data !== undefined,
    staleTime: 120_000,
  });

  async function handleRefresh(): Promise<void> {
    setRefreshing(true);
    try {
      const fresh = await apiClient.get<ExecutiveOverviewView>(
        `/executive-analytics/overview?days=${days}&refresh=true`,
      );
      queryClient.setQueryData(["executive-overview", days], fresh);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <RoleGuard user={meQuery.data} permission="analytics:read">
      {overviewQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load executive analytics.
        </p>
      ) : (
        <ExecutiveDashboard
          overview={overviewQuery.data ?? null}
          days={days}
          isLoading={overviewQuery.isLoading}
          isRefreshing={refreshing}
          onDaysChange={setDays}
          onRefresh={() => void handleRefresh()}
        />
      )}
    </RoleGuard>
  );
}
