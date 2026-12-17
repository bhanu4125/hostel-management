import type { NextFunction, Request, Response } from "express";

export interface RouteStats {
  method: string;
  path: string;
  requests: number;
  errors: number;
  totalDurationMs: number;
  maxDurationMs: number;
  avgDurationMs: number;
}

export interface MetricsSnapshot {
  generatedAt: string;
  uptimeSeconds: number;
  requestsTotal: number;
  byStatusClass: Record<string, number>;
  routes: RouteStats[];
  memory: { rssBytes: number; heapUsedBytes: number };
}

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Collapse id segments so `/users/<uuid>` aggregates as `/users/:id`. */
export function normalizePath(path: string): string {
  return path
    .split("/")
    .map((segment) => (UUID_SEGMENT.test(segment) || /^\d+$/.test(segment) ? ":id" : segment))
    .join("/");
}

/**
 * In-process HTTP metrics: request totals by route template and status
 * class, plus latency aggregates. Deliberately dependency-free — the
 * process is the scrape target; Prometheus can poll /metrics.
 */
export class MetricsService {
  private requestsTotal = 0;
  private readonly byStatusClass = new Map<string, number>();
  private readonly routes = new Map<string, RouteStats & { key: string }>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  record(input: { method: string; path: string; statusCode: number; durationMs: number }): void {
    this.requestsTotal += 1;
    const statusClass = `${Math.floor(input.statusCode / 100)}xx`;
    this.byStatusClass.set(statusClass, (this.byStatusClass.get(statusClass) ?? 0) + 1);

    const path = normalizePath(input.path);
    const key = `${input.method} ${path}`;
    const existing = this.routes.get(key) ?? {
      key,
      method: input.method,
      path,
      requests: 0,
      errors: 0,
      totalDurationMs: 0,
      maxDurationMs: 0,
      avgDurationMs: 0,
    };
    existing.requests += 1;
    if (input.statusCode >= 500) existing.errors += 1;
    existing.totalDurationMs += input.durationMs;
    existing.maxDurationMs = Math.max(existing.maxDurationMs, input.durationMs);
    existing.avgDurationMs = Math.round((existing.totalDurationMs / existing.requests) * 100) / 100;
    this.routes.set(key, existing);
  }

  middleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      const startedAt = this.now();
      res.on("finish", () => {
        if (
          req.path === "/health" ||
          req.path.startsWith("/metrics") ||
          req.path.startsWith("/api/v1/metrics")
        ) {
          return;
        }
        this.record({
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs: Math.max(0, this.now() - startedAt),
        });
      });
      next();
    };
  }

  snapshot(): MetricsSnapshot {
    const memory = process.memoryUsage();
    return {
      generatedAt: new Date(this.now()).toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      requestsTotal: this.requestsTotal,
      byStatusClass: Object.fromEntries([...this.byStatusClass.entries()].sort()),
      routes: [...this.routes.values()]
        .map(({ key: _key, ...stats }) => stats)
        .sort((a, b) => b.requests - a.requests),
      memory: { rssBytes: memory.rss, heapUsedBytes: memory.heapUsed },
    };
  }
}
