import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Assigns every request a correlation id (echoed back as `x-request-id`)
 * and emits one structured JSON log line per response. Health checks are
 * skipped so probe traffic does not flood the logs.
 */
export interface LoggerOptions {
  /** Sink for log lines; injectable for tests. Defaults to stdout. */
  write?: (line: string) => void;
  skipPaths?: readonly string[];
}

export function requestLogger(options: LoggerOptions = {}) {
  const write = options.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const skipPaths = new Set(options.skipPaths ?? ["/health"]);

  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = Date.now();
    req.requestId = req.header("x-request-id") ?? randomUUID();
    res.setHeader("x-request-id", req.requestId);

    res.on("finish", () => {
      if (skipPaths.has(req.path)) {
        return;
      }
      write(
        JSON.stringify({
          level: res.statusCode >= 500 ? "error" : "info",
          event: "http_request",
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        }),
      );
    });

    next();
  };
}
