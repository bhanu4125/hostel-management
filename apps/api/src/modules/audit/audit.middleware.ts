import type { NextFunction, Request, Response } from "express";
import type { AuditService } from "./audit.service.js";
import { computeDiff } from "./audit.service.js";
import type { AuditActionType } from "./audit.types.js";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function resolveAction(req: Request): AuditActionType {
  if (req.path.endsWith("/login")) return "LOGIN";
  if (req.path.endsWith("/logout")) return "LOGOUT";
  switch (req.method) {
    case "POST":
      return "CREATE";
    case "DELETE":
      return "DELETE";
    default:
      return "UPDATE";
  }
}

/**
 * Derives the audited entity from the URL: `/api/v1/users/123` → `Users`.
 * Handlers may override by setting `res.locals.auditEntity` (and
 * `auditEntityId` / `auditBefore` for richer entries).
 */
function resolveEntity(req: Request): string {
  const segments = req.path.split("/").filter(Boolean);
  const apiIndex = segments.indexOf("v1");
  const resource = apiIndex >= 0 ? segments[apiIndex + 1] : segments[segments.length - 1];
  if (!resource) return "Unknown";
  return resource.charAt(0).toUpperCase() + resource.slice(1);
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * Express interceptor: records every successful mutating request with the
 * actor (from `req.user`), action, entity, entity id, IP and a sanitized
 * before/after diff of the request body. Recording is fire-and-forget —
 * an audit-store failure is logged but never breaks the request.
 */
export function auditLogger(service: AuditService) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!MUTATING_METHODS.has(req.method)) {
      next();
      return;
    }

    res.on("finish", () => {
      if (res.statusCode >= 400) {
        return;
      }
      const locals = res.locals as Record<string, unknown>;
      const before = asRecord(locals["auditBefore"]);
      const after = asRecord(req.body) ?? {};
      const diff = computeDiff(before, after);

      void service
        .record({
          actorId: req.user?.id ?? null,
          action: resolveAction(req),
          entity:
            typeof locals["auditEntity"] === "string" ? locals["auditEntity"] : resolveEntity(req),
          entityId:
            typeof locals["auditEntityId"] === "string"
              ? locals["auditEntityId"]
              : typeof req.params["id"] === "string"
                ? req.params["id"]
                : null,
          ipAddress: req.ip ?? null,
          metadata: {
            method: req.method,
            path: req.originalUrl,
            statusCode: res.statusCode,
            diff,
          },
        })
        .catch((error: unknown) => {
          console.error("Failed to write audit log", error);
        });
    });

    next();
  };
}
