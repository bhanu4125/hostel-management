"use client";

import { useMutation } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ApiClientError, apiClient, type AuthUser } from "@/lib/api-client";
import { SecurityScannerConsole } from "@/components/gatepasses/SecurityScannerConsole";
import type { GatePreview } from "@/components/gatepasses/gatepass-types";

/**
 * Security gate console: verify a signed QR token, see the student/pass card
 * instantly, then record check-out or check-in with the exact server time.
 */
export default function SecurityGatePage() {
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<GatePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });

  function toErrorMessage(err: unknown): string {
    return err instanceof ApiClientError ? err.message : "Verification failed — try again.";
  }

  const previewMutation = useMutation({
    mutationFn: (value: string) =>
      apiClient.post<GatePreview>("/gate-passes/verify/preview", { token: value }),
    onSuccess: (data) => {
      setPreview(data);
      setError(null);
    },
    onError: (err) => {
      setPreview(null);
      setError(toErrorMessage(err));
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: () => apiClient.post<GatePreview>("/gate-passes/verify/checkout", { token }),
    onSuccess: (data) => {
      setPreview(data);
      setError(null);
    },
    onError: (err) => setError(toErrorMessage(err)),
  });

  const checkinMutation = useMutation({
    mutationFn: () => apiClient.post<GatePreview>("/gate-passes/verify/checkin", { token }),
    onSuccess: (data) => {
      setPreview(data);
      setError(null);
    },
    onError: (err) => setError(toErrorMessage(err)),
  });

  return (
    <RoleGuard user={meQuery.data} permission="gatepasses:verify">
      <SecurityScannerConsole
        preview={preview}
        isPreviewLoading={previewMutation.isPending}
        isSubmitting={checkoutMutation.isPending || checkinMutation.isPending}
        error={error}
        onScan={(value) => {
          setToken(value);
          previewMutation.mutate(value);
        }}
        onCheckout={() => checkoutMutation.mutate()}
        onCheckin={() => checkinMutation.mutate()}
        onReset={() => {
          setPreview(null);
          setError(null);
          setToken("");
        }}
      />
    </RoleGuard>
  );
}
