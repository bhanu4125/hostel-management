"use client";

import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import type { AuditEntryView } from "./audit-types";

function renderValue(value: unknown): string {
  if (value === undefined) return "—";
  if (value === null) return "null";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * Expandable before/after diff drawer for one audit entry. Entries written
 * by the audit middleware carry `metadata.diff`; service-level entries fall
 * back to a raw metadata view.
 */
export function AuditDiffDrawer({
  entry,
  onClose,
}: {
  entry: AuditEntryView | null;
  onClose: () => void;
}) {
  const diff = entry?.metadata?.diff;
  const keys = diff
    ? [
        ...new Set([
          ...(diff.changedKeys ?? []),
          ...Object.keys(diff.after ?? {}),
          ...Object.keys(diff.before ?? {}),
        ]),
      ]
    : [];

  return (
    <Drawer
      open={entry !== null}
      onClose={onClose}
      title="Audit entry"
      description={
        entry
          ? `${entry.action} · ${entry.entity}${entry.entityId ? ` · ${entry.entityId}` : ""}`
          : undefined
      }
    >
      {entry ? (
        <div className="flex flex-col gap-4">
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">When</dt>
              <dd className="font-medium">{new Date(entry.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Actor</dt>
              <dd className="font-medium">{entry.actorLabel ?? entry.actorId ?? "system"}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Action</dt>
              <dd>
                <Badge tone="accent">{entry.action}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">IP address</dt>
              <dd className="font-medium">{entry.ipAddress ?? "—"}</dd>
            </div>
          </dl>

          {diff ? (
            <div>
              <h4 className="mb-2 text-sm font-semibold">Before → after</h4>
              {keys.length === 0 ? (
                <p className="text-sm text-ink-muted">No field changes recorded.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-hairline">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-hairline bg-surface-secondary/70 text-left">
                        <th
                          scope="col"
                          className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                        >
                          Field
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                        >
                          Before
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"
                        >
                          After
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {keys.map((key) => {
                        const changed = (diff.changedKeys ?? []).includes(key);
                        return (
                          <tr key={key} className="border-b border-hairline/70 last:border-b-0">
                            <td className="px-3 py-2 font-medium">
                              {key}
                              {changed ? (
                                <span className="ml-2 text-xs text-accent-strong">changed</span>
                              ) : null}
                            </td>
                            <td className="break-all px-3 py-2 tabular-nums">
                              {renderValue(diff.before?.[key])}
                            </td>
                            <td className="break-all px-3 py-2 tabular-nums">
                              {renderValue(diff.after?.[key])}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div>
              <h4 className="mb-2 text-sm font-semibold">Metadata</h4>
              <pre className="overflow-x-auto rounded-md border border-hairline bg-surface-secondary p-3 text-xs leading-relaxed">
                {JSON.stringify(entry.metadata ?? {}, null, 2)}
              </pre>
            </div>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}
