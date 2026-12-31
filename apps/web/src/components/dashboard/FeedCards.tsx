"use client";

import { useQuery } from "@tanstack/react-query";
import { Wrench } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { apiClient } from "@/lib/api-client";
import { formatINR } from "@/components/analytics/analytics-types";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  relativeTime,
  type AuditEntry,
  type ComplaintSummary,
  type InvoiceSummary,
  type NoticeSummary,
} from "./dashboard-types";

function FeedShell({
  title,
  description,
  href,
  linkLabel,
  loading,
  children,
}: {
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  loading: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        {href && linkLabel ? (
          <Link
            href={href}
            className="shrink-0 text-xs font-medium text-accent hover:underline"
          >
            {linkLabel}
          </Link>
        ) : null}
      </CardHeader>
      <CardContent className="flex-1">
        {loading ? (
          <div className="space-y-3">
            <Skeleton height="1.5rem" />
            <Skeleton height="1.5rem" />
            <Skeleton height="1.5rem" />
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

const STATUS_TONE: Record<string, BadgeTone> = {
  PAID: "success",
  ACTIVE: "success",
  OPEN: "warning",
  OVERDUE: "danger",
  URGENT: "danger",
  HIGH: "warning",
  REJECTED: "danger",
  PENDING: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

/** Append-only audit trail preview for roles that may read it. */
export function ActivityFeed() {
  const logs = useQuery({
    queryKey: ["dashboard", "audit-logs"],
    queryFn: () => apiClient.get<AuditEntry[]>("/audit-logs?limit=6"),
    staleTime: 60_000,
  });
  const rows = logs.data ?? [];

  return (
    <FeedShell
      title="Recent activity"
      description="Latest audited actions across the portal"
      href="/dashboard/audit-logs"
      linkLabel="View trail"
      loading={logs.isLoading}
    >
      {rows.length === 0 ? (
        <EmptyState title="No activity yet" description="Audited actions appear here in real time." />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent/70"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">
                  <span className="font-medium">{row.action.replace(/_/g, " ").toLowerCase()}</span>{" "}
                  · {row.entity}
                </p>
                <p className="text-xs text-ink-muted">{relativeTime(row.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </FeedShell>
  );
}

/** Latest published notices with audience targeting. */
export function NoticesCard() {
  const notices = useQuery({
    queryKey: ["dashboard", "notices"],
    queryFn: () => apiClient.get<NoticeSummary[]>("/notices?limit=4"),
    staleTime: 60_000,
  });
  const rows = [...(notices.data ?? [])].sort(
    (a, b) => Number(b.isPinned) - Number(a.isPinned) || b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <FeedShell
      title="Notice board"
      description="Pinned and recent announcements"
      href="/dashboard/notices"
      linkLabel="All notices"
      loading={notices.isLoading}
    >
      {rows.length === 0 ? (
        <EmptyState title="No notices" description="Published announcements appear here." />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-md border border-hairline px-3 py-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-ink">{row.title}</p>
                {row.isPinned ? (
                  <Badge tone="accent">Pinned</Badge>
                ) : (
                  <Badge tone="neutral">{row.audience}</Badge>
                )}
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{row.body}</p>
              <p className="mt-1 text-[11px] text-ink-muted">{relativeTime(row.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </FeedShell>
  );
}

/** Latest invoices with derived status and amount paid. */
export function InvoicesCard() {
  const invoices = useQuery({
    queryKey: ["dashboard", "invoices"],
    queryFn: () => apiClient.get<InvoiceSummary[]>("/fee-invoices?limit=5"),
    staleTime: 60_000,
  });
  const rows = [...(invoices.data ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <FeedShell
      title="Invoice activity"
      description="Most recent billing documents"
      href="/dashboard/fees"
      linkLabel="Open ledger"
      loading={invoices.isLoading}
    >
      {rows.length === 0 ? (
        <EmptyState title="No invoices" description="Generated invoices appear here." />
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{row.invoiceNumber}</p>
                <p className="text-xs text-ink-muted">
                  {row.dueDate
                    ? `due ${new Date(row.dueDate).toLocaleDateString()}`
                    : "no due date"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular-nums text-xs text-ink-muted">
                  {formatINR(row.paidMinor)} paid
                </span>
                <Badge tone={STATUS_TONE[row.effectiveStatus] ?? "neutral"}>
                  {row.effectiveStatus.replace(/_/g, " ")}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
    </FeedShell>
  );
}

/** Open maintenance tickets with priority and SLA breach flags. */
export function ComplaintsCard() {
  const complaints = useQuery({
    queryKey: ["dashboard", "complaints"],
    queryFn: () => apiClient.get<ComplaintSummary[]>("/complaints?limit=5"),
    staleTime: 60_000,
  });
  const rows = (complaints.data ?? []).filter(
    (row) => row.status !== "RESOLVED" && row.status !== "CLOSED",
  );

  return (
    <FeedShell
      title="Open complaints"
      description="Tickets awaiting action"
      href="/dashboard/complaints"
      linkLabel="All tickets"
      loading={complaints.isLoading}
    >
      {rows.length === 0 ? (
        <EmptyState
          title="Inbox zero"
          description="No open maintenance tickets right now."
          icon={<Wrench className="h-6 w-6" />}
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{row.title}</p>
                <p className="text-xs text-ink-muted">
                  {row.category.toLowerCase()} · {relativeTime(row.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge tone={STATUS_TONE[row.priority] ?? "neutral"}>{row.priority}</Badge>
                {row.isBreached ? <Badge tone="danger">SLA breach</Badge> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </FeedShell>
  );
}
