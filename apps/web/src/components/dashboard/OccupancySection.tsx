"use client";

import { useQuery } from "@tanstack/react-query";
import { BedDouble, Building2, DoorOpen, PieChart } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatPercent } from "@/components/analytics/analytics-types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { StatCard } from "./StatCard";
import type { OccupancyResponse, RoomSummary } from "./dashboard-types";

/**
 * Live occupancy KPIs: four cards (occupancy %, total / available /
 * occupied rooms) backed by the occupancy + rooms endpoints, refreshed
 * every 30 seconds so the numbers stay real-time.
 */
export function OccupancyStats() {
  const occupancy = useQuery({
    queryKey: ["occupancy"],
    queryFn: () => apiClient.get<OccupancyResponse>("/occupancy"),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
  const rooms = useQuery({
    queryKey: ["rooms", "summary"],
    queryFn: () => apiClient.get<RoomSummary[]>("/rooms?limit=100"),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });

  if (occupancy.isLoading || rooms.isLoading) {
    return (
      <>
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  }

  const totals = occupancy.data?.totals;
  const roomList = rooms.data ?? [];
  const availableRooms = roomList.filter((room) => room.bedCounts.vacant > 0).length;
  const fullRooms = roomList.filter(
    (room) => room.bedCounts.total > 0 && room.bedCounts.occupied === room.bedCounts.total,
  ).length;
  const freeBeds = totals?.vacant ?? 0;
  const blockCount = occupancy.data?.blocks.length ?? 0;

  return (
    <>
      <StatCard
        label="Occupancy"
        value={totals ? formatPercent(totals.occupancyRate) : "—"}
        sub={totals ? `${totals.occupied} of ${totals.totalBeds} beds filled` : "Unavailable"}
        icon={<PieChart aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="accent"
        live
      />
      <StatCard
        label="Total rooms"
        value={String(roomList.length)}
        sub={blockCount > 0 ? `across ${blockCount} blocks` : "Inventory loading"}
        icon={<Building2 aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="neutral"
      />
      <StatCard
        label="Available rooms"
        value={String(availableRooms)}
        sub={`${freeBeds} beds still free`}
        icon={<DoorOpen aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="success"
        live
      />
      <StatCard
        label="Occupied rooms"
        value={String(fullRooms)}
        sub={roomList.length > 0 ? `${roomList.length - availableRooms} with no free bed` : "—"}
        icon={<BedDouble aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="warning"
      />
    </>
  );
}

/** Per-block occupancy bars: name, rate and a filled capacity track. */
export function BlockOccupancy() {
  const occupancy = useQuery({
    queryKey: ["occupancy"],
    queryFn: () => apiClient.get<OccupancyResponse>("/occupancy"),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });

  if (occupancy.isLoading) {
    return (
      <Card className="p-5">
        <Skeleton height="1rem" width="45%" />
        <div className="mt-5 space-y-5">
          <Skeleton height="2.75rem" />
          <Skeleton height="2.75rem" />
          <Skeleton height="2.75rem" />
        </div>
      </Card>
    );
  }

  const blocks = [...(occupancy.data?.blocks ?? [])].sort(
    (a, b) => b.counts.occupancyRate - a.counts.occupancyRate,
  );

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Occupancy by block</CardTitle>
          <CardDescription>Live bed fill rate, refreshed every 30s</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {blocks.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">No blocks inventoried yet.</p>
        ) : (
          blocks.map((block) => {
            const percent = Math.round(block.counts.occupancyRate * 100);
            const tone =
              percent >= 90 ? "bg-danger" : percent >= 60 ? "bg-warning" : "bg-accent";
            return (
              <div key={block.blockId}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium text-ink">Block {block.blockName}</span>
                  <span className="tabular-nums text-ink-muted">
                    {block.counts.occupied}/{block.counts.totalBeds} beds ·{" "}
                    <span className="font-semibold text-ink">{percent}%</span>
                  </span>
                </div>
                <div
                  role="img"
                  aria-label={`Block ${block.blockName}: ${percent}% occupied`}
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-secondary"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${tone}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
