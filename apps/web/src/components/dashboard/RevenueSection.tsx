"use client";

import { useQuery } from "@tanstack/react-query";
import { IndianRupee, PiggyBank, Receipt, TrendingUp, TriangleAlert } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { hasPermission, type Role } from "@hms/shared";
import {
  formatHours,
  formatINR,
  formatPercent,
  type ExecutiveOverviewView,
} from "@/components/analytics/analytics-types";
import { BarChart } from "@/components/ui/BarChart";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { StatCard } from "./StatCard";
import type { InvoiceSummary } from "./dashboard-types";

function useExecutiveOverview(days = 30) {
  return useQuery({
    queryKey: ["executive-overview", days],
    queryFn: () =>
      apiClient.get<ExecutiveOverviewView>(`/executive-analytics/overview?days=${days}`),
    staleTime: 60_000,
  });
}

/**
 * Fee KPI cards derived from the invoice ledger — used by roles that can
 * read invoices but not the executive analytics feed (accountant, student).
 */
export function FeeStats() {
  const invoices = useQuery({
    queryKey: ["fee-invoices", "summary"],
    queryFn: () => apiClient.get<InvoiceSummary[]>("/fee-invoices?limit=100"),
    staleTime: 30_000,
  });

  if (invoices.isLoading) {
    return (
      <>
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  }

  const rows = invoices.data ?? [];
  const collected = rows.reduce((sum, row) => sum + row.paidMinor, 0);
  const outstanding = rows.reduce((sum, row) => sum + Math.max(0, row.balanceMinor), 0);
  const overdue = rows.filter((row) => row.effectiveStatus === "OVERDUE").length;

  return (
    <>
      <StatCard
        label="Invoices"
        value={String(rows.length)}
        sub="in your ledger"
        icon={<Receipt aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="neutral"
      />
      <StatCard
        label="Collected"
        value={formatINR(collected)}
        sub="payments received"
        icon={<IndianRupee aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="success"
      />
      <StatCard
        label="Outstanding"
        value={formatINR(outstanding)}
        sub="still due"
        icon={<PiggyBank aria-hidden="true" className="h-4.5 w-4.5" />}
        tone="warning"
      />
      <StatCard
        label="Overdue"
        value={String(overdue)}
        sub="past due date"
        icon={<TriangleAlert aria-hidden="true" className="h-4.5 w-4.5" />}
        tone={overdue > 0 ? "danger" : "success"}
      />
    </>
  );
}

function StatRow({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex items-baseline justify-between text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={`font-medium tabular-nums ${danger ? "text-danger" : "text-ink"}`}>
        {value}
      </span>
    </div>
  );
}

/** Revenue analytics card: collection progress + complaint SLA health. */
export function RevenueCard({ role }: { role: Role }) {
  const overview = useExecutiveOverview(30);

  if (overview.isLoading) {
    return (
      <Card className="p-5">
        <Skeleton height="1rem" width="50%" />
        <Skeleton className="mt-4" height="2.5rem" width="60%" />
        <div className="mt-4 space-y-3">
          <Skeleton height="0.9rem" />
          <Skeleton height="0.9rem" />
          <Skeleton height="0.9rem" />
        </div>
      </Card>
    );
  }

  const fees = overview.data?.fees;
  const complaints = overview.data?.complaints;
  const rate = fees ? Math.round(fees.collectionRate * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Revenue &amp; service</CardTitle>
          <CardDescription>Last {overview.data?.windowDays ?? 30} days of fee collection</CardDescription>
        </div>
        <TrendingUp aria-hidden="true" className="h-5 w-5 text-accent" />
      </CardHeader>
      <CardContent>
        <p className="font-serif text-4xl font-semibold tracking-tight text-accent-strong tabular-nums">
          {fees ? formatINR(fees.collectedMinor) : "—"}
        </p>
        <p className="text-xs text-ink-muted">
          {fees && fees.invoicedMinor > 0
            ? `${formatPercent(fees.collectionRate)} of ${formatINR(fees.invoicedMinor)} invoiced`
            : "collected in the last 30 days"}
        </p>
        <div
          role="img"
          aria-label={`${rate}% of invoiced amount collected`}
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-secondary"
        >
          <div
            className="h-full rounded-full bg-accent transition-all duration-700"
            style={{ width: `${fees && fees.invoicedMinor > 0 ? rate : 100}%` }}
          />
        </div>
        <div className="mt-4 space-y-2">
          <StatRow label="Invoiced" value={fees ? formatINR(fees.invoicedMinor) : "—"} />
          <StatRow label="Collected" value={fees ? formatINR(fees.collectedMinor) : "—"} />
          <StatRow label="Outstanding" value={fees ? formatINR(fees.outstandingMinor) : "—"} />
          <StatRow
            label={`Overdue (${fees?.overdueCount ?? 0})`}
            value={fees ? formatINR(fees.overdueMinor) : "—"}
            danger={(fees?.overdueCount ?? 0) > 0}
          />
        </div>
        {hasPermission(role, "complaints:read") && complaints ? (
          <div className="mt-4 border-t border-hairline pt-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Complaint SLA
              </p>
              {complaints.breachedCount > 0 ? (
                <Badge tone="danger">{complaints.breachedCount} breached</Badge>
              ) : (
                <Badge tone="success">On track</Badge>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="font-serif text-xl font-semibold tabular-nums">
                  {complaints.openCount}
                </p>
                <p className="text-[11px] text-ink-muted">open</p>
              </div>
              <div>
                <p className="font-serif text-xl font-semibold tabular-nums">
                  {formatHours(complaints.avgResolutionHours)}
                </p>
                <p className="text-[11px] text-ink-muted">avg resolve</p>
              </div>
              <div>
                <p className="font-serif text-xl font-semibold tabular-nums">
                  {complaints.resolvedCount}
                </p>
                <p className="text-[11px] text-ink-muted">resolved</p>
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Interactive daily mess headcount trend (hover bars for exact values). */
export function MessTrendCard() {
  const overview = useExecutiveOverview(30);
  const trend = overview.data?.messTrend ?? [];

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Mess headcount trend</CardTitle>
          <CardDescription>Expected diners per day — residents minus leave and opt-outs</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {overview.isLoading ? (
          <Skeleton height="12rem" />
        ) : (
          <BarChart
            data={trend.map((point) => ({
              label: new Date(point.date).toLocaleDateString([], {
                month: "short",
                day: "numeric",
              }),
              value: point.totalExpected,
              hint: `${point.byMeal.LUNCH ?? 0} at lunch`,
            }))}
            ariaLabel="Daily expected mess headcount"
            formatValue={(value) => `${value} diners`}
            height={192}
            emptyMessage="No mess trend in this window yet."
          />
        )}
      </CardContent>
    </Card>
  );
}
