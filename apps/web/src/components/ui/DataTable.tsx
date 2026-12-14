"use client";

import { useMemo, useState, type ReactNode } from "react";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  /** Cell renderer; defaults to reading `key` off the row as a string. */
  render?: (row: T) => ReactNode;
  /** Enables click-to-sort on this column using the raw row value. */
  sortable?: boolean;
  numeric?: boolean;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: readonly T[];
  caption: string;
  emptyMessage?: string;
  /** Stable row identity; falls back to the row index when omitted. */
  rowKey?: (row: T) => string;
}

type SortDirection = "asc" | "desc";

function cellText<T>(column: DataTableColumn<T>, row: T): string | number {
  const value = (row as Record<string, unknown>)[column.key];
  return typeof value === "string" || typeof value === "number" ? value : "";
}

/**
 * Crisp editorial data table: hairline row rules, tabular numerals for
 * numeric columns, left-aligned headers, an explicit empty state, and
 * optional client-side sorting for sortable columns.
 */
export function DataTable<T>({
  columns,
  rows,
  caption,
  emptyMessage = "No records to show yet.",
  rowKey,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; direction: SortDirection } | null>(null);

  const sortedRows = useMemo(() => {
    if (!sort) return [...rows];
    const column = columns.find((candidate) => candidate.key === sort.key);
    if (!column) return [...rows];
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const aValue = cellText(column, a);
      const bValue = cellText(column, b);
      if (typeof aValue === "number" && typeof bValue === "number") {
        return (aValue - bValue) * factor;
      }
      return String(aValue).localeCompare(String(bValue)) * factor;
    });
  }, [rows, columns, sort]);

  function toggleSort(key: string): void {
    setSort((current) =>
      current?.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" },
    );
  }

  return (
    <div className="overflow-x-auto rounded-md border border-hairline bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-hairline bg-surface-secondary/70">
            {columns.map((column) => {
              const isSorted = sort?.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    isSorted ? (sort.direction === "asc" ? "ascending" : "descending") : undefined
                  }
                  className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted ${
                    column.numeric ? "text-right" : "text-left"
                  }`}
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column.key)}
                      className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink"
                    >
                      {column.header}
                      <span aria-hidden="true">
                        {isSorted ? (sort.direction === "asc" ? "▲" : "▼") : "↕"}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-ink-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedRows.map((row, index) => (
              <tr
                key={rowKey ? rowKey(row) : index}
                className="border-b border-hairline/70 last:border-b-0 hover:bg-surface-secondary/50"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-4 py-3 text-ink ${
                      column.numeric ? "text-right tabular-nums" : ""
                    }`}
                  >
                    {column.render ? column.render(row) : cellText(column, row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
