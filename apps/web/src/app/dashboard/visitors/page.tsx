"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { VisitorLogPanel, type CreateVisitorValues } from "@/components/visitors/VisitorLogPanel";
import type { HostSummary, IdProofType, VisitorView } from "@/components/visitors/visitor-types";

/** Visitor log container: security desk + student pre-registration. */
export default function VisitorsPage() {
  const queryClient = useQueryClient();
  const [hostQuery, setHostQuery] = useState("");

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const visitorsQuery = useQuery<VisitorView[]>({
    queryKey: ["visitors"],
    queryFn: () => apiClient.get<VisitorView[]>("/visitors?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const hostsQuery = useQuery<HostSummary[]>({
    queryKey: ["visitor-hosts", hostQuery],
    queryFn: () =>
      apiClient.get<HostSummary[]>(`/visitors/host-search?q=${encodeURIComponent(hostQuery)}`),
    enabled: me !== undefined && me.role !== "STUDENT" && hostQuery.trim().length >= 2,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["visitors"] });

  const createMutation = useMutation({
    mutationFn: (values: CreateVisitorValues) =>
      apiClient.post("/visitors", {
        ...(values.hostId ? { hostId: values.hostId } : {}),
        visitorName: values.visitorName,
        phone: values.phone || null,
        purpose: values.purpose || null,
        expectedAt: values.expectedAt ? new Date(values.expectedAt).toISOString() : null,
        idProofType: values.idProofType,
        idProofNumber: values.idProofNumber || null,
      }),
    onSuccess: invalidate,
  });
  const checkInMutation = useMutation({
    mutationFn: ({
      visitor,
      proof,
    }: {
      visitor: VisitorView;
      proof: { idProofType: IdProofType; idProofNumber: string };
    }) => apiClient.post(`/visitors/${visitor.id}/check-in`, proof),
    onSuccess: invalidate,
  });
  const checkOutMutation = useMutation({
    mutationFn: (visitor: VisitorView) => apiClient.post(`/visitors/${visitor.id}/check-out`, {}),
    onSuccess: invalidate,
  });
  const cancelMutation = useMutation({
    mutationFn: (visitor: VisitorView) => apiClient.post(`/visitors/${visitor.id}/cancel`, {}),
    onSuccess: invalidate,
  });

  return (
    <RoleGuard user={me} permission="visitors:read">
      {visitorsQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the visitor log.
        </p>
      ) : (
        <VisitorLogPanel
          visitors={visitorsQuery.data ?? []}
          hosts={hostsQuery.data ?? []}
          canManageGate={me ? hasPermission(me.role, "visitors:check-in") : false}
          isStudent={me?.role === "STUDENT"}
          isLoading={visitorsQuery.isLoading}
          onHostQuery={setHostQuery}
          onCreate={(values) => createMutation.mutate(values)}
          onCheckIn={(visitor, proof) => checkInMutation.mutate({ visitor, proof })}
          onCheckOut={(visitor) => checkOutMutation.mutate(visitor)}
          onCancel={(visitor) => cancelMutation.mutate(visitor)}
        />
      )}
    </RoleGuard>
  );
}
