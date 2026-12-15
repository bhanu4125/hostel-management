"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import type { GatePassType } from "./gatepass-types";
import { TYPE_HINTS, TYPE_LABELS } from "./gatepass-types";

export interface GatePassFormValues {
  type: GatePassType;
  reason: string;
  destination: string;
  exitAt: string;
  expectedReturnAt: string;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/** Student gate-pass application form. Datetime-local values are converted to ISO instants on submit. */
export function GatePassForm({ onSubmit }: { onSubmit: (values: GatePassFormValues) => void }) {
  const [type, setType] = useState<GatePassType>("DAY_OUTING");
  const [destination, setDestination] = useState("");
  const [reason, setReason] = useState("");
  const [exitAt, setExitAt] = useState("");
  const [expectedReturnAt, setExpectedReturnAt] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setError("Please give a short reason (at least 3 characters)");
      return;
    }
    if (!exitAt || !expectedReturnAt) {
      setError("Choose both the exit time and the expected return time");
      return;
    }
    onSubmit({
      type,
      reason: reason.trim(),
      destination: destination.trim(),
      exitAt: new Date(exitAt).toISOString(),
      expectedReturnAt: new Date(expectedReturnAt).toISOString(),
    });
    setError(undefined);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Apply for a gate pass</CardTitle>
        <CardDescription>
          Your warden reviews every request. The QR code appears here once it is approved.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gp-type" className="text-sm font-medium text-ink">
              Pass type
            </label>
            <select
              id="gp-type"
              className={selectClass}
              value={type}
              onChange={(e) => setType(e.target.value as GatePassType)}
            >
              {(Object.keys(TYPE_LABELS) as GatePassType[]).map((key) => (
                <option key={key} value={key}>
                  {TYPE_LABELS[key]}
                </option>
              ))}
            </select>
            <p className="text-xs text-ink-muted">{TYPE_HINTS[type]}</p>
          </div>
          <Input
            label="Destination (optional)"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="e.g. City centre, Hyderabad"
          />
          <Input
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Family visit, medical appointment…"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Exit at"
              type="datetime-local"
              value={exitAt}
              onChange={(e) => setExitAt(e.target.value)}
            />
            <Input
              label="Expected return"
              type="datetime-local"
              value={expectedReturnAt}
              onChange={(e) => setExpectedReturnAt(e.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit">Submit request</Button>
        </form>
      </CardContent>
    </Card>
  );
}
