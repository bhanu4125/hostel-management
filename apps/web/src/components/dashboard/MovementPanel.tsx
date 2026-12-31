"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, LogIn, MapPinned } from "lucide-react";
import type { ReactNode } from "react";
import { hasPermission, type Role } from "@hms/shared";
import { apiClient } from "@/lib/api-client";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { isToday, relativeTime, type AllocationSummary, type GatePassSummary } from "./dashboard-types";

interface UserSummary {
  id: string;
  fullName: string;
}

interface MovementPanelProps {
  role: Role;
  currentUserId: string;
}

function MiniStat({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <div className="rounded-lg border border-hairline bg-surface-secondary/60 px-3 py-3 text-center">
      <span aria-hidden="true" className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-md bg-surface text-accent">
        {icon}
      </span>
      <p className="font-serif text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-[11px] text-ink-muted">{label}</p>
    </div>
  );
}

/**
 * Today's arrivals and departures (allocation start/end dates) plus
 * expected gate-pass returns, followed by the most recent move-ins.
 */
export function MovementPanel({ role, currentUserId }: MovementPanelProps) {
  const canAllocations = hasPermission(role, "allocations:read");
  const canPasses = hasPermission(role, "gatepasses:read");
  const canUsers = hasPermission(role, "users:read");

  const allocations = useQuery({
    queryKey: ["dashboard", "allocations"],
    queryFn: () => apiClient.get<AllocationSummary[]>("/allocations?limit=12"),
    enabled: canAllocations,
    staleTime: 30_000,
  });
  const passes = useQuery({
    queryKey: ["dashboard", "gate-passes"],
    queryFn: () => apiClient.get<GatePassSummary[]>("/gate-passes?limit=30"),
    enabled: canPasses,
    staleTime: 30_000,
  });
  const users = useQuery({
    queryKey: ["users", "map"],
    queryFn: () => apiClient.get<UserSummary[]>("/users?limit=100"),
    enabled: canUsers,
    staleTime: 5 * 60_000,
  });

  const nameById = new Map((users.data ?? []).map((user) => [user.id, user.fullName]));
  const labelFor = (studentId: string): string => {
    if (studentId === currentUserId) return "You";
    return nameById.get(studentId) ?? `Resident ${studentId.slice(0, 8)}`;
  };

  const allocationRows = allocations.data ?? [];
  const passRows = passes.data ?? [];
  const arrivals = allocationRows.filter((row) => isToday(row.startDate));
  const departures = allocationRows.filter((row) => isToday(row.endDate));
  const expectedReturns = passRows.filter(
    (row) =>
      isToday(row.expectedReturnAt) && (row.status === "APPROVED" || row.status === "USED"),
  );
  const currentlyOut = passRows.filter(
    (row) => row.status === "USED" && row.actualReturnAt === null,
  );
  const recent = [...allocationRows]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  const loading = allocations.isLoading || passes.isLoading;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Today&rsquo;s movement</CardTitle>
          <CardDescription>
            {new Date().toLocaleDateString([], {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            <Skeleton height="4.5rem" />
            <Skeleton height="6rem" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <MiniStat label="Arrivals" value={arrivals.length} icon={<ArrowDownLeft className="h-4 w-4" />} />
              <MiniStat label="Departures" value={departures.length} icon={<ArrowUpRight className="h-4 w-4" />} />
              <MiniStat label="Out now" value={currentlyOut.length} icon={<MapPinned className="h-4 w-4" />} />
            </div>

            {expectedReturns.length > 0 ? (
              <p className="mt-3 flex items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                <LogIn aria-hidden="true" className="h-4 w-4 shrink-0" />
                {expectedReturns.length} expected return{expectedReturns.length === 1 ? "" : "s"}{" "}
                today
              </p>
            ) : null}

            <div className="mt-4 border-t border-hairline pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Recent move-ins
              </p>
              {recent.length === 0 ? (
                <EmptyState
                  title="No movement yet"
                  description="Arrivals and departures show up here as allocations change."
                />
              ) : (
                <ul className="mt-2 space-y-2">
                  {recent.map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3 rounded-md px-1 py-1.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{labelFor(row.studentId)}</p>
                        <p className="text-xs text-ink-muted">
                          since {new Date(row.startDate).toLocaleDateString()} ·{" "}
                          {relativeTime(row.createdAt)}
                        </p>
                      </div>
                      <Badge tone={row.status === "ACTIVE" ? "success" : "neutral"}>
                        {row.status.replace(/_/g, " ")}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
