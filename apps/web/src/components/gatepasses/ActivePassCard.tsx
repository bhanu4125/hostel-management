"use client";

import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { GatePassView } from "./gatepass-types";
import { TYPE_LABELS, formatWindow } from "./gatepass-types";

export interface ActivePassCardProps {
  pass: GatePassView;
  qrToken: string | null;
  isLoadingQr?: boolean;
}

/**
 * The student's live pass card: window, destination and the signed QR token
 * to present at the gate. Once checked out, the card flips to the
 * checked-out state (the same token is scanned again on return).
 */
export function ActivePassCard({ pass, qrToken, isLoadingQr = false }: ActivePassCardProps) {
  const checkedOut = pass.checkedOutAt !== null;
  return (
    <Card className="border-accent/40 bg-surface">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>
            {TYPE_LABELS[pass.type]} pass{" "}
            <span className="text-sm font-normal text-ink-muted">
              {checkedOut ? "· checked out" : "· ready at the gate"}
            </span>
          </CardTitle>
          <Badge tone={checkedOut ? "warning" : "success"}>
            {checkedOut ? "Out now" : "Approved"}
          </Badge>
        </div>
        <CardDescription>{formatWindow(pass)}</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Destination</dt>
            <dd className="font-medium">{pass.destination ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Reason</dt>
            <dd className="font-medium">{pass.reason}</dd>
          </div>
          {checkedOut ? (
            <div>
              <dt className="text-ink-muted">Checked out at</dt>
              <dd className="font-medium">
                {new Date(pass.checkedOutAt as string).toLocaleString()}
              </dd>
            </div>
          ) : null}
          {pass.approvalRemarks ? (
            <div>
              <dt className="text-ink-muted">Warden&apos;s note</dt>
              <dd className="font-medium">{pass.approvalRemarks}</dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {checkedOut ? "Show this token again when you return" : "Show this token at the gate"}
          </p>
          {isLoadingQr ? (
            <p role="status" className="text-sm text-ink-muted">
              Preparing your QR token…
            </p>
          ) : qrToken ? (
            <code
              aria-label="Gate pass QR token"
              className="block break-all rounded-sm border border-hairline bg-surface-secondary px-3 py-3 text-center font-mono text-xs leading-relaxed text-ink"
            >
              {qrToken}
            </code>
          ) : (
            <p className="text-sm text-ink-muted">QR token unavailable right now.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
