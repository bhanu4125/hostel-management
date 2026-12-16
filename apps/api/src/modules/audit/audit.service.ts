import { paginate } from "@hms/shared";
import { notFound } from "../../common/errors.js";
import type { ListAuditQuery } from "./audit.validator.js";
import type { AuditRepository } from "./audit.repository.js";
import type { AuditRecord, FieldDiff, RecordAuditInput } from "./audit.types.js";

const SENSITIVE_KEY = /password|token|secret|authorization|cookie/i;
const MAX_STRING_LENGTH = 500;
export const REDACTED = "[REDACTED]";

/**
 * Deep-copies a value for storage, redacting credential-like keys at any
 * depth and truncating very long strings so audit rows stay bounded.
 */
export function sanitizeForAudit(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForAudit(item));
  }
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = SENSITIVE_KEY.test(key) ? REDACTED : sanitizeForAudit(entry);
    }
    return result;
  }
  if (typeof value === "string" && value.length > MAX_STRING_LENGTH) {
    return `${value.slice(0, MAX_STRING_LENGTH)}…`;
  }
  return value;
}

/**
 * Shallow before/after diff over plain objects: keys whose sanitized values
 * differ (including keys present on only one side), with both sides
 * sanitized snapshots attached for context.
 */
export function computeDiff(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
): FieldDiff {
  const sanitizedBefore = (sanitizeForAudit(before ?? {}) ?? {}) as Record<string, unknown>;
  const sanitizedAfter = (sanitizeForAudit(after ?? {}) ?? {}) as Record<string, unknown>;
  const keys = new Set([...Object.keys(sanitizedBefore), ...Object.keys(sanitizedAfter)]);
  const changedKeys = [...keys].filter(
    (key) => JSON.stringify(sanitizedBefore[key]) !== JSON.stringify(sanitizedAfter[key]),
  );
  return { changedKeys, before: sanitizedBefore, after: sanitizedAfter };
}

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  async record(input: RecordAuditInput): Promise<AuditRecord> {
    return this.repository.create({
      ...input,
      entityId: input.entityId ?? null,
      ipAddress: input.ipAddress ?? null,
      metadata: (sanitizeForAudit(input.metadata ?? {}) ?? {}) as Record<string, unknown>,
    });
  }

  async list(query: ListAuditQuery) {
    const { entries, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.entity ? { entity: query.entity } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.from ? { from: new Date(query.from) } : {}),
      ...(query.to ? { to: new Date(query.to) } : {}),
    });
    return paginate(entries, { page: query.page, limit: query.limit, total });
  }

  async getById(id: string): Promise<AuditRecord> {
    const entry = await this.repository.findById(id);
    if (!entry) throw notFound("Audit log entry");
    return entry;
  }
}
