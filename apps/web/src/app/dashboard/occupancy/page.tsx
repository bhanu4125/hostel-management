"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { OccupancyHeatmap } from "@/components/occupancy/OccupancyHeatmap";
import type { OccupancyHeatmapData } from "@/components/occupancy/occupancy-types";
import { ApiClientError, apiClient, type AuthUser } from "@/lib/api-client";

/**
 * Occupancy heatmap page: reads the Redis-cached `/occupancy/heatmap`
 * endpoint; Refresh forces a server-side recompute via `?refresh=true`.
 */
export default function OccupancyPage() {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });

  const heatmapQuery = useQuery<OccupancyHeatmapData>({
    queryKey: ["occupancy-heatmap"],
    queryFn: () => apiClient.get<OccupancyHeatmapData>("/occupancy/heatmap"),
    enabled: meQuery.data !== undefined,
    staleTime: 60_000,
  });

  async function handleRefresh(): Promise<void> {
    setRefreshing(true);
    try {
      const fresh = await apiClient.get<OccupancyHeatmapData>("/occupancy/heatmap?refresh=true");
      queryClient.setQueryData(["occupancy-heatmap"], fresh);
    } finally {
      setRefreshing(false);
    }
  }

  const me = meQuery.data;
  return (
    <RoleGuard user={me} permission="occupancy:read">
      {heatmapQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {heatmapQuery.error instanceof ApiClientError
            ? heatmapQuery.error.message
            : "Could not load occupancy."}
        </p>
      ) : (
        <OccupancyHeatmap
          heatmap={heatmapQuery.data ?? null}
          isLoading={heatmapQuery.isLoading}
          isRefreshing={refreshing}
          onRefresh={() => void handleRefresh()}
        />
      )}
    </RoleGuard>
  );
}
