export interface AuditDiff {
  changedKeys: string[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface AuditEntryView {
  id: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: (Record<string, unknown> & { diff?: AuditDiff }) | null;
  ipAddress: string | null;
  createdAt: string;
  actorLabel?: string | undefined;
}

export interface AuditFilters {
  entity: string;
  entityId: string;
  actorId: string;
  action: string;
  from: string;
  to: string;
}
