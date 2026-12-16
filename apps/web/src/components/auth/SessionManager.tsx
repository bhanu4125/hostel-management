"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";

export interface SessionView {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export interface SessionManagerProps {
  sessions: SessionView[];
  isLoading?: boolean;
  onRevoke: (session: SessionView) => void;
}

/** Signed-in sessions (refresh-token records) with per-session revocation. */
export function SessionManager({ sessions, isLoading = false, onRevoke }: SessionManagerProps) {
  const columns: DataTableColumn<SessionView>[] = [
    {
      key: "userAgent",
      header: "Device",
      render: (s) => (
        <span>
          <span className="block max-w-xs truncate font-medium">
            {s.userAgent ?? "Unknown device"}
          </span>
          <span className="block text-xs text-ink-muted">{s.ipAddress ?? "—"}</span>
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Signed in",
      render: (s) => new Date(s.createdAt).toLocaleString(),
    },
    {
      key: "expiresAt",
      header: "Expires",
      render: (s) => new Date(s.expiresAt).toLocaleDateString(),
    },
    {
      key: "isCurrent",
      header: "This device",
      render: (s) => (s.isCurrent ? <Badge tone="accent">Current session</Badge> : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      render: (s) => (
        <Button variant="ghost" size="sm" onClick={() => onRevoke(s)}>
          Revoke
        </Button>
      ),
    },
  ];

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">My sessions</h2>
        <p className="text-sm text-ink-muted">
          Devices signed in to your account. Revoking a session signs that device out immediately.
        </p>
      </div>
      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading sessions…
        </p>
      ) : (
        <DataTable
          caption="Active sessions"
          columns={columns}
          rows={sessions}
          rowKey={(s) => s.id}
          emptyMessage="No active sessions found."
        />
      )}
    </section>
  );
}
