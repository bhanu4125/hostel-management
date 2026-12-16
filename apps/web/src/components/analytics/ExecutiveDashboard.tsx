"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { formatHours, formatINR, formatPercent } from "./analytics-types";
import type { ExecutiveOverviewView } from "./analytics-types";

export interface ExecutiveDashboardProps {
  overview: ExecutiveOverviewView | null;
  days: number;
  isLoading?: boolean;
  isRefreshing?: boolean;
  onDaysChange: (days: number) => void;
  onRefresh: () => void;
}

function StatRow({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="flex items-baseline justify-between text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={`font-medium tabular-nums ${danger ? "text-danger" : ""}`}>{value}</span>
    </div>
  );
}

/**
 * Editorial executive dashboard: KPI cards for occupancy, fee collection
 * and complaint SLA performance, tabular status/priority breakdowns, and a
 * lightweight CSS bar chart of daily expected mess headcount.
 */
export function ExecutiveDashboard({
  overview,
  days,
  isLoading = false,
  isRefreshing = false,
  onDaysChange,
  onRefresh,
}: ExecutiveDashboardProps) {
  if (isLoading) {
    return (
      <p role="status" className="py-16 text-center text-sm text-ink-muted">
        Loading executive analytics…
      </p>
    );
  }

  if (!overview) {
    return (
      <section>
        <h2 className="font-serif text-2xl font-semibold">Executive overview</h2>
        <p className="py-10 text-center text-sm text-ink-muted">
          No analytics available yet — they appear once residents, invoices and complaints exist.
        </p>
      </section>
    );
  }

  const { occupancy, fees, complaints, messTrend } = overview;
  const maxTrend = Math.max(1, ...messTrend.map((p) => p.totalExpected));

  const feeStatusColumns: DataTableColumn<{ status: string; count: number }>[] = [
    { key: "status", header: "Invoice status", render: (r) => r.status.replace(/_/g, " ") },
    { key: "count", header: "Invoices", numeric: true },
  ];
  const feeStatusRows = Object.entries(fees.byStatus).map(([status, count]) => ({ status, count }));

  const priorityColumns: DataTableColumn<{ priority: string; count: number }>[] = [
    { key: "priority", header: "Priority", render: (r) => r.priority },
    { key: "count", header: "Open + resolved", numeric: true },
  ];
  const priorityRows = Object.entries(complaints.byPriority).map(([priority, count]) => ({
    priority,
    count,
  }));

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Executive overview</h2>
          <p className="text-sm text-ink-muted">
            Last {overview.windowDays} days · updated{" "}
            {new Date(overview.generatedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {[7, 30, 90].map((d) => (
            <Button
              key={d}
              variant={days === d ? "primary" : "secondary"}
              size="sm"
              onClick={() => onDaysChange(d)}
              aria-pressed={days === d}
            >
              {d}d
            </Button>
          ))}
          <Button variant="ghost" size="sm" loading={isRefreshing} onClick={onRefresh}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Occupancy</CardTitle>
            <CardDescription>{occupancy.totalBeds} beds inventoried</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-4xl font-semibold text-accent-strong">
              {formatPercent(occupancy.occupancyRate)}
            </p>
            <div
              className="mt-3 flex h-3 overflow-hidden rounded-full border border-hairline"
              role="img"
              aria-label={`${formatPercent(occupancy.occupancyRate)} of beds occupied`}
            >
              <span className="bg-accent" style={{ width: `${occupancy.occupancyRate * 100}%` }} />
              <span
                className="bg-warning/60"
                style={{
                  width: `${occupancy.totalBeds ? (occupancy.reserved / occupancy.totalBeds) * 100 : 0}%`,
                }}
              />
              <span
                className="bg-danger/50"
                style={{
                  width: `${occupancy.totalBeds ? (occupancy.maintenance / occupancy.totalBeds) * 100 : 0}%`,
                }}
              />
            </div>
            <div className="mt-3 space-y-1.5">
              <StatRow label="Occupied" value={String(occupancy.occupied)} />
              <StatRow label="Vacant" value={String(occupancy.vacant)} />
              <StatRow label="Reserved" value={String(occupancy.reserved)} />
              <StatRow label="Maintenance" value={String(occupancy.maintenance)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fee collection</CardTitle>
            <CardDescription>
              {formatPercent(fees.collectionRate)} of invoiced amount collected
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-4xl font-semibold text-accent-strong">
              {formatPercent(fees.collectionRate)}
            </p>
            <div className="mt-3 space-y-1.5">
              <StatRow label="Invoiced" value={formatINR(fees.invoicedMinor)} />
              <StatRow label="Collected" value={formatINR(fees.collectedMinor)} />
              <StatRow label="Outstanding" value={formatINR(fees.outstandingMinor)} />
              <StatRow
                label={`Overdue (${fees.overdueCount})`}
                value={formatINR(fees.overdueMinor)}
                danger={fees.overdueCount > 0}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Complaint SLA</CardTitle>
            <CardDescription>Average resolution and active breaches</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="font-serif text-4xl font-semibold">
              {formatHours(complaints.avgResolutionHours)}
              <span className="ml-2 text-base font-normal text-ink-muted">avg resolution</span>
            </p>
            <div className="mt-3 space-y-1.5">
              <StatRow label="Open tickets" value={String(complaints.openCount)} />
              <StatRow
                label="Breached now"
                value={String(complaints.breachedCount)}
                danger={complaints.breachedCount > 0}
              />
              <StatRow label="Resolved" value={String(complaints.resolvedCount)} />
            </div>
            {complaints.breachedCount > 0 ? (
              <p className="mt-3">
                <Badge tone="danger">
                  {complaints.breachedCount} SLA breach{complaints.breachedCount === 1 ? "" : "es"}{" "}
                  active
                </Badge>
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Mess headcount trend</CardTitle>
            <CardDescription>
              Expected diners per day (residents − leave − opt-outs)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {messTrend.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">
                No trend data in this window yet.
              </p>
            ) : (
              <div
                className="flex h-40 items-end gap-1.5"
                role="img"
                aria-label="Daily expected mess headcount chart"
              >
                {messTrend.map((point) => (
                  <div
                    key={point.date}
                    title={`${point.date}: ${point.totalExpected} expected`}
                    className="flex-1 rounded-t-sm bg-accent/80"
                    style={{ height: `${Math.max(3, (point.totalExpected / maxTrend) * 100)}%` }}
                  />
                ))}
              </div>
            )}
            {messTrend.length > 0 ? (
              <p className="mt-2 flex justify-between text-xs tabular-nums text-ink-muted">
                <span>{messTrend[0]?.date}</span>
                <span>
                  peak {maxTrend} · latest {messTrend[messTrend.length - 1]?.totalExpected}
                </span>
              </p>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <DataTable
            caption="Invoices by status"
            columns={feeStatusColumns}
            rows={feeStatusRows}
            rowKey={(r) => r.status}
            emptyMessage="No invoices in this window."
          />
          <DataTable
            caption="Complaints by priority"
            columns={priorityColumns}
            rows={priorityRows}
            rowKey={(r) => r.priority}
            emptyMessage="No complaints recorded."
          />
        </div>
      </div>
    </section>
  );
}
