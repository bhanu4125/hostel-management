"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StudentGateCard } from "./StudentGateCard";
import type { GatePreview } from "./gatepass-types";

export interface SecurityScannerConsoleProps {
  preview: GatePreview | null;
  isPreviewLoading?: boolean;
  isSubmitting?: boolean;
  error: string | null;
  onScan: (token: string) => void;
  onCheckout: () => void;
  onCheckin: () => void;
  onReset: () => void;
}

/**
 * Security desk console: paste/scan a signed QR token, verify the student
 * instantly, then record check-out or check-in with that single action.
 * The direction button follows the pass state returned by the API.
 */
export function SecurityScannerConsole({
  preview,
  isPreviewLoading = false,
  isSubmitting = false,
  error,
  onScan,
  onCheckout,
  onCheckin,
  onReset,
}: SecurityScannerConsoleProps) {
  const [token, setToken] = useState("");
  const [localError, setLocalError] = useState<string | undefined>(undefined);

  function handleScan(event: FormEvent): void {
    event.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setLocalError("Paste or scan a QR token first");
      return;
    }
    setLocalError(undefined);
    onScan(trimmed);
  }

  function handleReset(): void {
    setToken("");
    setLocalError(undefined);
    onReset();
  }

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Security gate</h2>
        <p className="text-sm text-ink-muted">
          Scan the student&apos;s QR token to verify their pass, then record the movement.
        </p>
      </div>

      <form
        onSubmit={handleScan}
        className="flex flex-wrap items-end gap-3 rounded-md border border-hairline bg-surface p-4"
      >
        <div className="min-w-64 flex-1">
          <Input
            label="QR token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Scan or paste the signed token…"
            error={localError}
            autoComplete="off"
            autoFocus
          />
        </div>
        <Button type="submit" loading={isPreviewLoading}>
          Verify token
        </Button>
        {preview || error ? (
          <Button type="button" variant="ghost" onClick={handleReset}>
            Clear
          </Button>
        ) : null}
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-sm border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      {isPreviewLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Verifying token…
        </p>
      ) : preview ? (
        <div className="mt-6">
          <StudentGateCard preview={preview} />
          <div className="mt-4 flex items-center gap-3">
            {preview.direction === "CHECKOUT" ? (
              <Button size="lg" loading={isSubmitting} onClick={onCheckout}>
                Check-Out Student
              </Button>
            ) : preview.direction === "CHECKIN" ? (
              <Button size="lg" loading={isSubmitting} onClick={onCheckin}>
                Check-In Student
              </Button>
            ) : (
              <p className="text-sm font-medium text-ink-muted">
                This pass is already completed — no gate action needed.
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-ink-muted">
          No token verified yet. Scan a student&apos;s QR pass to begin.
        </p>
      )}
    </section>
  );
}
