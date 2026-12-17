"use client";

import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";

export interface OpenApiOperation {
  summary?: string;
  tags?: string[];
}

export interface OpenApiDoc {
  openapi: string;
  info: { title: string; version: string; description?: string };
  tags?: Array<{ name: string }>;
  paths: Record<string, Record<string, OpenApiOperation>>;
}

export interface ApiReferenceProps {
  spec: OpenApiDoc | null;
  isLoading?: boolean;
}

interface EndpointRow {
  method: string;
  path: string;
  summary: string;
}

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;

const METHOD_CLASSES: Record<string, string> = {
  GET: "border-success/40 bg-success/10 text-success",
  POST: "border-accent/40 bg-accent/10 text-accent",
  PATCH: "border-warning/40 bg-warning/10 text-warning",
  DELETE: "border-danger/40 bg-danger/10 text-danger",
  PUT: "border-hairline bg-surface-secondary text-ink",
};

/** Groups operations by tag, preserving the spec's declared tag order. */
export function groupEndpoints(spec: OpenApiDoc): Array<{ tag: string; endpoints: EndpointRow[] }> {
  const byTag = new Map<string, EndpointRow[]>();
  for (const [path, operations] of Object.entries(spec.paths)) {
    for (const method of HTTP_METHODS) {
      const operation = operations[method];
      if (!operation) continue;
      const tag = operation.tags?.[0] ?? "Other";
      const rows = byTag.get(tag) ?? [];
      rows.push({ method: method.toUpperCase(), path, summary: operation.summary ?? "" });
      byTag.set(tag, rows);
    }
  }

  const ordered: string[] = [];
  for (const tag of spec.tags ?? []) {
    if (byTag.has(tag.name)) ordered.push(tag.name);
  }
  for (const tag of [...byTag.keys()].sort()) {
    if (!ordered.includes(tag)) ordered.push(tag);
  }
  return ordered.map((tag) => ({ tag, endpoints: byTag.get(tag) ?? [] }));
}

/**
 * Human-readable API reference rendered from the live OpenAPI document
 * served by the API (GET /api/v1/openapi.json) — always in sync by
 * construction, with a quick text filter across paths and summaries.
 */
export function ApiReference({ spec, isLoading = false }: ApiReferenceProps) {
  const [filter, setFilter] = useState("");

  const groups = useMemo(() => {
    if (!spec) return [];
    const needle = filter.trim().toLowerCase();
    return groupEndpoints(spec)
      .map((group) => ({
        tag: group.tag,
        endpoints: needle
          ? group.endpoints.filter(
              (e) =>
                e.path.toLowerCase().includes(needle) || e.summary.toLowerCase().includes(needle),
            )
          : group.endpoints,
      }))
      .filter((group) => group.endpoints.length > 0);
  }, [spec, filter]);

  if (isLoading || !spec) {
    return <p className="text-sm text-ink-muted">Loading API reference…</p>;
  }

  const endpointCount = groups.reduce((sum, g) => sum + g.endpoints.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{spec.info.title}</h1>
        <p className="text-sm text-ink-muted">
          Version {spec.info.version}
          {spec.info.description ? ` — ${spec.info.description}` : ""}
        </p>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Filter endpoints
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search by path or summary…"
          className="h-10 rounded-sm border border-hairline bg-surface px-3 placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
        />
      </label>

      {endpointCount === 0 ? (
        <EmptyState
          title={`No endpoints match “${filter}”`}
          description="Try a different search term."
        />
      ) : null}

      {groups.map((group) => (
        <section key={group.tag} aria-label={group.tag} className="flex flex-col gap-2">
          <h2 className="font-serif text-xl font-semibold">{group.tag}</h2>
          <ul className="divide-y divide-hairline rounded-md border border-hairline">
            {group.endpoints.map((endpoint) => (
              <li
                key={`${endpoint.method} ${endpoint.path}`}
                className="flex flex-wrap items-center gap-3 px-4 py-2.5"
              >
                <span
                  className={`inline-block w-16 shrink-0 rounded-sm border px-2 py-0.5 text-center font-mono text-[11px] font-bold ${METHOD_CLASSES[endpoint.method] ?? METHOD_CLASSES["PUT"]}`}
                >
                  {endpoint.method}
                </span>
                <code className="font-mono text-sm">{endpoint.path}</code>
                <span className="text-sm text-ink-muted">{endpoint.summary}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
