"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { StudentComplaints } from "@/components/complaints/StudentComplaints";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import type { TicketFormValues } from "@/components/complaints/TicketForm";
import type { ComplaintView } from "@/components/complaints/complaint-types";

interface RoomRow {
  id: string;
  roomNumber: string;
}

/** Student complaints container: my tickets + room options for the form. */
export default function ComplaintsPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const complaintsQuery = useQuery<ComplaintView[]>({
    queryKey: ["complaints"],
    queryFn: () => apiClient.get<ComplaintView[]>("/complaints?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const roomsQuery = useQuery<RoomRow[]>({
    queryKey: ["complaint-rooms"],
    queryFn: () => apiClient.get<RoomRow[]>("/rooms?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["complaints"] });

  const createMutation = useMutation({
    mutationFn: (values: TicketFormValues) => apiClient.post("/complaints", values),
    onSuccess: invalidate,
  });
  const closeMutation = useMutation({
    mutationFn: (complaint: ComplaintView) =>
      apiClient.post(`/complaints/${complaint.id}/close`, {}),
    onSuccess: invalidate,
  });

  const rooms = useMemo(
    () =>
      (roomsQuery.data ?? []).map((room) => ({ id: room.id, label: `Room ${room.roomNumber}` })),
    [roomsQuery.data],
  );

  const complaints = useMemo(
    () =>
      (complaintsQuery.data ?? []).map((complaint) => ({
        ...complaint,
        roomLabel: complaint.roomId
          ? (rooms.find((r) => r.id === complaint.roomId)?.label ?? "")
          : undefined,
      })),
    [complaintsQuery.data, rooms],
  );

  return (
    <RoleGuard user={me} permission="complaints:read">
      {complaintsQuery.isError ? (
        <ErrorState
          message="Could not load your complaints. Please try again."
          onRetry={() => void complaintsQuery.refetch()}
        />
      ) : complaintsQuery.isLoading ? (
        <LoadingState label="Loading your complaints…" />
      ) : (
        <StudentComplaints
          complaints={complaints}
          rooms={rooms}
          onCreate={(values) => createMutation.mutate(values)}
          onClose={(complaint) => closeMutation.mutate(complaint)}
        />
      )}
    </RoleGuard>
  );
}
