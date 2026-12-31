"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, RefreshCw, Wrench } from "lucide-react";
import { hasPermission, type Permission } from "@hms/shared";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";
import { RoleBadge } from "@/components/layout/RoleBadge";
import { Avatar } from "@/components/users/Avatar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { StatCard } from "@/components/dashboard/StatCard";
import { BlockOccupancy, OccupancyStats } from "@/components/dashboard/OccupancySection";
import { FeeStats, MessTrendCard, RevenueCard } from "@/components/dashboard/RevenueSection";
import { MovementPanel } from "@/components/dashboard/MovementPanel";
import {
  ActivityFeed,
  ComplaintsCard,
  InvoicesCard,
  NoticesCard,
} from "@/components/dashboard/FeedCards";
import { QuickActions } from "@/components/dashboard/QuickActions";
import type { ComplaintSummary, NoticeSummary } from "@/components/dashboard/dashboard-types";

/** Fallback KPIs for roles that can read neither occupancy nor fees. */
function GenericStats() {
  const complaints = useQuery({
    queryKey: ["dashboard", "complaints-all"],
    queryFn: () => apiClient.get<ComplaintSummary[]>("/complaints?limit=100"),
    staleTime: 60_000,
  });
  const notices = useQuery({
    queryKey: ["dashboard", "notices-all"],
    queryFn: () => apiClient.get<NoticeSummary[]>("/notices?limit=100"),
    staleTime: 60_000,
  });
  const open = (complaints.data ?? []).filter(
    (row) => row.status !== "RESOLVED" && row.status !== "CLOSED",
  ).length;

  return (
    <>
      <StatCard
        label="Open complaints"
        value={complaints.isLoading ? "—" : String(open)}
        sub="tickets awaiting action"
        icon={<Wrench aria-hidden="true" className="h-4.5 w-4.5" />}
        tone={open > 0 ? "warning" : "success"}
      />
      <StatCard
        label="Notices"
        value={notices.isLoading ? "—" : String((notices.data ?? []).length)}
        sub="published announcements"
        icon={<Bell aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="neutral"
      />
    </>
  );
}

/** Compact account summary so the profile stays one click away. */
function ProfileCard({ user }: { user: AuthUser }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Your profile</CardTitle>
          <CardDescription>Account details and active sessions</CardDescription>
        </div>
        <Link
          href="/dashboard/sessions"
          className="shrink-0 text-xs font-medium text-accent hover:underline"
        >
          Manage sessions
        </Link>
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        <Avatar userId={user.id} fullName={user.fullName} avatarFileId={user.avatarFileId} />
        <div className="min-w-0">
          <p className="truncate font-serif text-lg font-semibold tracking-tight text-ink">
            {user.fullName}
          </p>
          <p className="truncate text-sm text-ink-muted">{user.email}</p>
          <p className="truncate text-sm text-ink-muted">{user.phone ?? "No phone on file"}</p>
          <div className="mt-2">
            <RoleBadge role={user.role} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Operations dashboard: real-time occupancy KPIs, revenue analytics and
 * interactive charts, today's arrivals/departures, recent activity and
 * role-aware quick actions — every card gated by the shared RBAC matrix.
 */
export default function DashboardPage() {
  const queryClient = useQueryClient();
  const hasToken = tokenStore.getAccessToken() !== null;
  const [refreshing, setRefreshing] = useState(false);
  const { data: user } = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
    enabled: hasToken,
    retry: false,
  });

  const role = user?.role ?? "STUDENT";
  const can = (permission: Permission) => hasPermission(role, permission);

  const showOccupancy = can("occupancy:read");
  const showFeesKpis = !showOccupancy && can("fee-invoices:read");
  const showGeneric = !showOccupancy && !showFeesKpis;
  const showAnalytics = can("analytics:read");
  const showMovement = can("allocations:read") || can("gatepasses:read");
  const showMidRow = showOccupancy || showAnalytics || showMovement;

  async function handleRefresh(): Promise<void> {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      setRefreshing(false);
    }
  }

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = user?.fullName?.split(" ")[0] ?? "";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-ink">
            {greeting}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Here is your hostel at a glance — live occupancy, movement, revenue
            and service levels.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-medium text-success sm:inline-flex">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-success animate-live-pulse"
            />
            Live · auto-refresh 30s
          </span>
          <Button
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={handleRefresh}
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </header>

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {showOccupancy ? <OccupancyStats /> : null}
        {showFeesKpis ? <FeeStats /> : null}
        {showGeneric ? <GenericStats /> : null}
      </div>

      {/* Mid row: block occupancy · revenue · movement */}
      {showMidRow ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {showOccupancy ? <BlockOccupancy /> : null}
          {showAnalytics ? <RevenueCard role={role} /> : null}
          {showMovement && user ? (
            <MovementPanel role={role} currentUserId={user.id} />
          ) : null}
        </div>
      ) : null}

      {/* Feed row: mess trend · complaints · activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        {showAnalytics ? <MessTrendCard /> : null}
        {can("complaints:read") ? <ComplaintsCard /> : null}
        {can("audit-logs:read") ? <ActivityFeed /> : null}
      </div>

      {/* Notices · invoices · profile */}
      <div className="grid gap-4 lg:grid-cols-3">
        {can("notices:read") ? <NoticesCard /> : null}
        {can("fee-invoices:read") ? <InvoicesCard /> : null}
        {user ? <ProfileCard user={user} /> : null}
      </div>

      <QuickActions role={role} />
    </div>
  );
}
