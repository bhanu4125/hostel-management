"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { WardenApprovalQueue } from "@/components/gatepasses/WardenApprovalQueue";
import type { CurfewAlertView, GatePassView } from "@/components/gatepasses/gatepass-types";

interface AlertsResult {
  generatedAt: string;
  active: CurfewAlertView[];
  lateReturns: CurfewAlertView[];
}

interface StudentRow {
  id: string;
  fullName: string;
  email: string;
}

/** Warden approval queue container: pending/approved lists + curfew alerts. */
export default function GatePassApprovalsPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const pendingQuery = useQuery<GatePassView[]>({
    queryKey: ["gate-passes-pending"],
    queryFn: () => apiClient.get<GatePassView[]>("/gate-passes?page=1&limit=100&status=PENDING"),
    enabled: me !== undefined,
  });
  const approvedQuery = useQuery<GatePassView[]>({
    queryKey: ["gate-passes-approved"],
    queryFn: () => apiClient.get<GatePassView[]>("/gate-passes?page=1&limit=100&status=APPROVED"),
    enabled: me !== undefined,
  });
  const alertsQuery = useQuery<AlertsResult>({
    queryKey: ["gate-pass-alerts"],
    queryFn: () => apiClient.get<AlertsResult>("/gate-passes/alerts"),
    enabled: me !== undefined,
  });
  const studentsQuery = useQuery<StudentRow[]>({
    queryKey: ["students-for-gatepasses"],
    queryFn: () => apiClient.get<StudentRow[]>("/users?page=1&limit=100&role=STUDENT"),
    enabled: me !== undefined,
  });

  const labelFor = (studentId: string) => {
    const found = (studentsQuery.data ?? []).find((s) => s.id === studentId);
    return found ? `${found.fullName} (${found.email})` : studentId;
  };
  const withLabels = (passes: GatePassView[]): GatePassView[] =>
    passes.map((pass) => ({ ...pass, studentLabel: labelFor(pass.studentId) }));

  const invalidateAll = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["gate-passes-pending"] }),
      queryClient.invalidateQueries({ queryKey: ["gate-passes-approved"] }),
      queryClient.invalidateQueries({ queryKey: ["gate-pass-alerts"] }),
      queryClient.invalidateQueries({ queryKey: ["gate-passes"] }),
    ]);

  const approveMutation = useMutation({
    mutationFn: ({ pass, remarks }: { pass: GatePassView; remarks: string }) =>
      apiClient.post(`/gate-passes/${pass.id}/approve`, { remarks: remarks || null }),
    onSuccess: () => void invalidateAll(),
  });
  const rejectMutation = useMutation({
    mutationFn: ({ pass, reason }: { pass: GatePassView; reason: string }) =>
      apiClient.post(`/gate-passes/${pass.id}/reject`, { reason }),
    onSuccess: () => void invalidateAll(),
  });

  const overdueAlerts: CurfewAlertView[] = [
    ...(alertsQuery.data?.active ?? []),
    ...(alertsQuery.data?.lateReturns ?? []),
  ].map((alert) => ({ ...alert, studentLabel: labelFor(alert.studentId) }));

  const loadError = pendingQuery.error ?? approvedQuery.error ?? alertsQuery.error;

  return (
    <RoleGuard user={me} permission="gatepasses:approve">
      {loadError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the approval queue.
        </p>
      ) : (
        <WardenApprovalQueue
          pending={withLabels(pendingQuery.data ?? [])}
          approved={withLabels(approvedQuery.data ?? [])}
          overdueAlerts={overdueAlerts}
          isLoading={pendingQuery.isLoading || alertsQuery.isLoading}
          onApprove={(pass, remarks) => approveMutation.mutate({ pass, remarks })}
          onReject={(pass, reason) => rejectMutation.mutate({ pass, reason })}
        />
      )}
    </RoleGuard>
  );
}
