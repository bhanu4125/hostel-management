"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { StudentGatePass } from "@/components/gatepasses/StudentGatePass";
import type { GatePassFormValues } from "@/components/gatepasses/GatePassForm";
import type { GatePassView, QrIssueView } from "@/components/gatepasses/gatepass-types";

/**
 * Student gate-pass page: application form, active QR pass card, and
 * history. The QR token is fetched for the first APPROVED pass (or the one
 * the student picks via "View QR").
 */
export default function GatePassesPage() {
  const queryClient = useQueryClient();
  const [qrPassId, setQrPassId] = useState("");

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const passesQuery = useQuery<GatePassView[]>({
    queryKey: ["gate-passes"],
    queryFn: () => apiClient.get<GatePassView[]>("/gate-passes?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const firstApprovedId = passesQuery.data?.find((pass) => pass.status === "APPROVED")?.id ?? "";
  const effectiveQrPassId = qrPassId || firstApprovedId;

  useEffect(() => {
    if (!qrPassId && firstApprovedId) setQrPassId(firstApprovedId);
  }, [qrPassId, firstApprovedId]);

  const qrQuery = useQuery<QrIssueView>({
    queryKey: ["gate-pass-qr", effectiveQrPassId],
    queryFn: () => apiClient.get<QrIssueView>(`/gate-passes/${effectiveQrPassId}/qr`),
    enabled: Boolean(effectiveQrPassId),
  });

  const invalidatePasses = () => queryClient.invalidateQueries({ queryKey: ["gate-passes"] });

  const createMutation = useMutation({
    mutationFn: (values: GatePassFormValues) =>
      apiClient.post("/gate-passes", {
        type: values.type,
        reason: values.reason,
        destination: values.destination || null,
        exitAt: values.exitAt,
        expectedReturnAt: values.expectedReturnAt,
      }),
    onSuccess: invalidatePasses,
  });
  const cancelMutation = useMutation({
    mutationFn: (pass: GatePassView) => apiClient.post(`/gate-passes/${pass.id}/cancel`, {}),
    onSuccess: invalidatePasses,
  });

  return (
    <RoleGuard user={me} permission="gatepasses:read">
      {passesQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load your gate passes.
        </p>
      ) : (
        <StudentGatePass
          passes={passesQuery.data ?? []}
          qrIssue={qrQuery.data ?? null}
          isLoadingQr={qrQuery.isLoading}
          currentUserId={me?.id ?? ""}
          isStudent={me?.role === "STUDENT"}
          canCreate={me ? hasPermission(me.role, "gatepasses:create") : false}
          onCreate={(values) => createMutation.mutate(values)}
          onCancel={(pass) => cancelMutation.mutate(pass)}
          onShowQr={(pass) => setQrPassId(pass.id)}
        />
      )}
    </RoleGuard>
  );
}
