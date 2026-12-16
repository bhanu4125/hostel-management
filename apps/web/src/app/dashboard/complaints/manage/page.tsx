"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { MaintenancePortal } from "@/components/complaints/MaintenancePortal";
import type { ComplaintView } from "@/components/complaints/complaint-types";

interface UserRow {
  id: string;
  fullName: string;
  email: string;
}
interface RoomRow {
  id: string;
  roomNumber: string;
}

/** Maintenance console container: staff queue, breaches, technician roster. */
export default function MaintenancePage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const complaintsQuery = useQuery<ComplaintView[]>({
    queryKey: ["complaints-maintenance"],
    queryFn: () => apiClient.get<ComplaintView[]>("/complaints?page=1&limit=100"),
    enabled: me !== undefined,
  });
  const breachesQuery = useQuery<ComplaintView[]>({
    queryKey: ["complaint-breaches"],
    queryFn: () => apiClient.get<ComplaintView[]>("/complaints/sla/breaches"),
    enabled: me !== undefined,
  });
  const techsQuery = useQuery<UserRow[]>({
    queryKey: ["technicians"],
    queryFn: () => apiClient.get<UserRow[]>("/users?page=1&limit=100&role=CARETAKER"),
    enabled: me !== undefined,
  });
  const roomsQuery = useQuery<RoomRow[]>({
    queryKey: ["complaint-rooms"],
    queryFn: () => apiClient.get<RoomRow[]>("/rooms?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["complaints-maintenance"] }),
      queryClient.invalidateQueries({ queryKey: ["complaint-breaches"] }),
      queryClient.invalidateQueries({ queryKey: ["complaints"] }),
    ]);

  const assignMutation = useMutation({
    mutationFn: ({ complaint, technicianId }: { complaint: ComplaintView; technicianId: string }) =>
      apiClient.post(`/complaints/${complaint.id}/assign`, { assignedToId: technicianId }),
    onSuccess: () => void invalidate(),
  });
  const startMutation = useMutation({
    mutationFn: (complaint: ComplaintView) =>
      apiClient.post(`/complaints/${complaint.id}/start`, {}),
    onSuccess: () => void invalidate(),
  });
  const resolveMutation = useMutation({
    mutationFn: ({ complaint, notes }: { complaint: ComplaintView; notes: string }) =>
      apiClient.post(`/complaints/${complaint.id}/resolve`, { resolutionNotes: notes }),
    onSuccess: () => void invalidate(),
  });
  const reopenMutation = useMutation({
    mutationFn: (complaint: ComplaintView) =>
      apiClient.post(`/complaints/${complaint.id}/reopen`, {}),
    onSuccess: () => void invalidate(),
  });

  const roomLabel = (roomId: string | null) =>
    roomId
      ? `Room ${(roomsQuery.data ?? []).find((r) => r.id === roomId)?.roomNumber ?? "?"}`
      : undefined;

  const withLabels = (rows: ComplaintView[]): ComplaintView[] =>
    rows.map((c) => ({ ...c, roomLabel: roomLabel(c.roomId) }));

  const technicians = useMemo(
    () =>
      (techsQuery.data ?? []).map((tech) => ({
        id: tech.id,
        label: `${tech.fullName} (${tech.email})`,
      })),
    [techsQuery.data],
  );

  const loadError = complaintsQuery.error ?? breachesQuery.error;

  return (
    <RoleGuard user={me} permission="complaints:read">
      {loadError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the maintenance queue.
        </p>
      ) : (
        <MaintenancePortal
          complaints={withLabels(complaintsQuery.data ?? [])}
          breaches={withLabels(breachesQuery.data ?? [])}
          technicians={technicians}
          currentUserId={me?.id ?? ""}
          canAssign={me ? hasPermission(me.role, "complaints:assign") : false}
          isLoading={complaintsQuery.isLoading}
          onAssign={(complaint, technicianId) => assignMutation.mutate({ complaint, technicianId })}
          onStart={(complaint) => startMutation.mutate(complaint)}
          onResolve={(complaint, notes) => resolveMutation.mutate({ complaint, notes })}
          onReopen={(complaint) => reopenMutation.mutate(complaint)}
        />
      )}
    </RoleGuard>
  );
}
