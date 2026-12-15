"use client";

import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { GatePreview } from "./gatepass-types";
import { TYPE_LABELS, formatOverdueMinutes, formatWindow } from "./gatepass-types";

export function initialsOf(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Instant verification card for the security desk: student identity
 * (initials monogram where a photo would sit), room, pass window, and the
 * next gate action implied by the pass direction.
 */
export function StudentGateCard({ preview }: { preview: GatePreview }) {
  const { pass, student, direction, roomLabel, isLate, lateMinutes } = preview;
  return (
    <Card className="border-accent/40 bg-surface">
      <CardHeader>
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent font-serif text-lg font-semibold text-white"
          >
            {student ? initialsOf(student.fullName) : "?"}
          </span>
          <div>
            <CardTitle>{student?.fullName ?? "Unknown student"}</CardTitle>
            <CardDescription>
              {student?.email ?? "—"}
              {roomLabel ? <> · {roomLabel}</> : null}
            </CardDescription>
          </div>
          <span className="ml-auto">
            {direction === "CHECKOUT" ? (
              <Badge tone="success">Ready to check out</Badge>
            ) : direction === "CHECKIN" ? (
              <Badge tone="warning">Ready to check in</Badge>
            ) : (
              <Badge tone="neutral">Completed</Badge>
            )}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Pass</dt>
            <dd className="font-medium">
              {TYPE_LABELS[pass.type]} · {formatWindow(pass)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Destination</dt>
            <dd className="font-medium">{pass.destination ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Reason</dt>
            <dd className="font-medium">{pass.reason}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Gate state</dt>
            <dd className="font-medium">
              {pass.checkedOutAt
                ? `Checked out ${new Date(pass.checkedOutAt).toLocaleString()}`
                : "Not checked out yet"}
              {pass.actualReturnAt
                ? ` · Returned ${new Date(pass.actualReturnAt).toLocaleString()}`
                : ""}
            </dd>
          </div>
        </dl>
        {isLate ? (
          <p
            role="alert"
            className="mt-4 rounded-sm border border-warning/50 bg-warning/10 px-3 py-2 text-sm font-medium text-warning"
          >
            Late return — {formatOverdueMinutes(lateMinutes)}. The warden will be notified via
            curfew alerts.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
