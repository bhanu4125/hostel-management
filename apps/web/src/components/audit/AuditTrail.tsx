"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { AuditDiffDrawer } from "./AuditDiffDrawer";
import type { AuditEntryView, AuditFilters } from "./audit-types";

export interface AuditTrailProps {
  entries: AuditEntryView[];
  filters: AuditFilters;
  page: number;
  hasNextPage: boolean;
  isLoading?: boolean;
  onFiltersChange: (filters: AuditFilters) => void;
  onPageChange: (page: number) => void;
}

const selectClass =
  "h-10 rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

const ACTIONS = ["", "CREATE", "UPDATE", "DELETE", "STATUS_CHANGE", "LOGIN", "LOGOUT", "EXPORT"];

/**
 * Admin audit trail viewer: filter bar (actor/entity/action/date range),
 * paginated entries, and an expandable before/after diff drawer per row.
 */
export function AuditTrail({
  entries,
  filters,
  page,
  hasNextPage,
  isLoading = false,
  onFiltersChange,
  onPageChange,
}: AuditTrailProps) {
  const [selected, setSelected] = useState<AuditEntryView | null>(null);

  const set = (patch: Partial<AuditFilters>) => onFiltersChange({ ...filters, ...patch });

  const columns: DataTableColumn<AuditEntryView>[] = [
    {
      key: "createdAt",
      header: "When",
      render: (e) => <span className="tabular-nums">{new Date(e.createdAt).toLocaleString()}</span>,
    },
    {
      key: "actorLabel",
      header: "Actor",
      render: (e) => e.actorLabel ?? e.actorId ?? "system",
    },
    {
      key: "entity",
      header: "Entity",
      render: (e) => (
        <span>
          <span className="block font-medium">{e.entity}</span>
          {e.entityId ? <span className="block text-xs text-ink-muted">{e.entityId}</span> : null}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (e) => <Badge tone="accent">{e.action}</Badge>,
    },
    { key: "ipAddress", header: "IP", render: (e) => e.ipAddress ?? "—" },
    {
      key: "actions",
      header: "Inspect",
      render: (e) => (
        <Button variant="ghost" size="sm" onClick={() => setSelected(e)}>
          View diff
        </Button>
      ),
    },
  ];

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Audit trail</h2>
        <p className="text-sm text-ink-muted">
          Immutable record of mutations across the hostel — filter, then expand any entry for its
          diff.
        </p>
      </div>

      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => e.preventDefault()}
        aria-label="Audit filters"
      >
        <Input
          label="Entity"
          value={filters.entity}
          onChange={(e) => set({ entity: e.target.value })}
          placeholder="e.g. Complaint"
        />
        <Input
          label="Entity ID"
          value={filters.entityId}
          onChange={(e) => set({ entityId: e.target.value })}
          placeholder="UUID…"
        />
        <Input
          label="Actor ID"
          value={filters.actorId}
          onChange={(e) => set({ actorId: e.target.value })}
          placeholder="UUID…"
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="audit-action" className="text-sm font-medium text-ink">
            Action
          </label>
          <select
            id="audit-action"
            className={selectClass}
            value={filters.action}
            onChange={(e) => set({ action: e.target.value })}
          >
            {ACTIONS.map((action) => (
              <option key={action || "all"} value={action}>
                {action || "All actions"}
              </option>
            ))}
          </select>
        </div>
        <Input
          label="From"
          type="datetime-local"
          value={filters.from}
          onChange={(e) => set({ from: e.target.value })}
        />
        <Input
          label="To"
          type="datetime-local"
          value={filters.to}
          onChange={(e) => set({ to: e.target.value })}
        />
      </form>

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading audit trail…
        </p>
      ) : (
        <DataTable
          caption="Audit log entries"
          columns={columns}
          rows={entries}
          rowKey={(e) => e.id}
          emptyMessage="No audit entries match these filters."
        />
      )}

      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-ink-muted">Page {page}</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasNextPage}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      <AuditDiffDrawer entry={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
