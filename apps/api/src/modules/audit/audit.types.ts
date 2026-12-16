export type AuditActionType =
  "CREATE" | "UPDATE" | "DELETE" | "STATUS_CHANGE" | "LOGIN" | "LOGOUT" | "EXPORT";

/** Immutable audit record as persisted. There is deliberately no update/delete port. */
export interface AuditRecord {
  id: string;
  actorId: string | null;
  action: AuditActionType;
  entity: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
}

export interface AuditListQuery {
  page: number;
  limit: number;
  actorId?: string;
  entity?: string;
  entityId?: string;
  action?: AuditActionType;
  from?: Date;
  to?: Date;
}

export interface AuditListResult {
  entries: AuditRecord[];
  total: number;
}

export interface RecordAuditInput {
  actorId: string | null;
  action: AuditActionType;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export interface FieldDiff {
  changedKeys: string[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}
