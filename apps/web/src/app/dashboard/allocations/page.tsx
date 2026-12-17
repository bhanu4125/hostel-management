"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ErrorState } from "@/components/ui/ErrorState";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { AllocationsAdmin } from "@/components/allocations/AllocationsAdmin";
import type {
  AllocationView,
  BedOption,
  RoomSwapView,
  StudentOption,
  WaitlistEntryView,
} from "@/components/allocations/allocation-types";
import type { BedView, RoomView } from "@/components/inventory/inventory-types";

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
}

/**
 * Allocations workspace container: allocations, waitlist and swaps backed by
 * the Phase 2A APIs. Students see their scoped views; wardens/admins manage.
 * Vacant-bed options are assembled from rooms + their beds (the API exposes
 * beds nested under rooms).
 */
export default function AllocationsPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;
  const isStudent = me?.role === "STUDENT";
  const canReadUsers = me ? hasPermission(me.role, "users:read") : false;

  const allocationsQuery = useQuery<AllocationView[]>({
    queryKey: ["allocations", me?.id],
    queryFn: () => {
      const base = "/allocations?page=1&limit=100";
      return apiClient.get<AllocationView[]>(
        isStudent ? `${base}&studentId=${me?.id ?? ""}` : base,
      );
    },
    enabled: me !== undefined,
  });

  const usersQuery = useQuery<AdminUserRow[]>({
    queryKey: ["students"],
    queryFn: () =>
      apiClient.get<AdminUserRow[]>("/users?page=1&limit=100&role=STUDENT&isActive=true"),
    enabled: canReadUsers,
  });

  const roomsQuery = useQuery<RoomView[]>({
    queryKey: ["rooms-options"],
    queryFn: () => apiClient.get<RoomView[]>("/rooms?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const bedsQueries = useQueries({
    queries: (roomsQuery.data ?? []).map((room) => ({
      queryKey: ["beds-options", room.id],
      queryFn: () => apiClient.get<BedView[]>(`/rooms/${room.id}/beds?page=1&limit=100`),
      enabled: me !== undefined,
    })),
  });

  const waitlistQuery = useQuery<WaitlistEntryView[]>({
    queryKey: ["waitlist"],
    queryFn: () => apiClient.get<WaitlistEntryView[]>("/waitlist?page=1&limit=100&status=WAITING"),
    enabled: me !== undefined,
  });

  const swapsQuery = useQuery<RoomSwapView[]>({
    queryKey: ["room-swaps"],
    queryFn: () => apiClient.get<RoomSwapView[]>("/room-swaps?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const students: StudentOption[] = (usersQuery.data ?? []).map((user) => ({
    id: user.id,
    label: `${user.fullName} (${user.email})`,
  }));
  const studentLabel = (id: string) => students.find((s) => s.id === id)?.label ?? id;

  const allBeds = bedsQueries.flatMap((q) => q.data ?? []);
  const roomById = new Map((roomsQuery.data ?? []).map((room) => [room.id, room]));
  const bedLabel = (bed: BedView) => {
    const room = roomById.get(bed.roomId);
    return room
      ? `Room ${room.roomNumber} · Bed ${bed.bedNumber} (${room.category.toLowerCase()}, ${room.acType === "AC" ? "AC" : "Non-AC"})`
      : `Bed ${bed.bedNumber}`;
  };
  const vacantBeds: BedOption[] = allBeds
    .filter((bed) => bed.isActive && bed.status === "VACANT")
    .map((bed) => ({ id: bed.id, label: bedLabel(bed) }));
  const bedLabelById = (bedId: string) => {
    const bed = allBeds.find((b) => b.id === bedId);
    return bed ? bedLabel(bed) : bedId;
  };

  const invalidate = (...keys: string[]) =>
    Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

  const assignMutation = useMutation({
    mutationFn: (values: { studentId: string; bedId: string; startDate: string; notes: string }) =>
      apiClient.post("/allocations", {
        studentId: values.studentId,
        bedId: values.bedId,
        startDate: values.startDate,
        notes: values.notes || null,
      }),
    onSuccess: () => void invalidate("allocations", "beds-options", "waitlist"),
  });
  const vacateMutation = useMutation({
    mutationFn: (allocation: AllocationView) =>
      apiClient.post(`/allocations/${allocation.id}/vacate`, {}),
    onSuccess: () => void invalidate("allocations", "beds-options", "waitlist"),
  });
  const transferMutation = useMutation({
    mutationFn: ({ allocation, newBedId }: { allocation: AllocationView; newBedId: string }) =>
      apiClient.post(`/allocations/${allocation.id}/transfer`, { newBedId }),
    onSuccess: () => void invalidate("allocations", "beds-options"),
  });
  const joinWaitlistMutation = useMutation({
    mutationFn: (values: { category: string; acType: string | null }) =>
      apiClient.post("/waitlist", values),
    onSuccess: () => void invalidate("waitlist"),
  });
  const cancelWaitlistMutation = useMutation({
    mutationFn: (entry: WaitlistEntryView) => apiClient.post(`/waitlist/${entry.id}/cancel`, {}),
    onSuccess: () => void invalidate("waitlist"),
  });
  const submitSwapMutation = useMutation({
    mutationFn: (values: {
      type: string;
      partnerId?: string;
      targetBedId?: string;
      reason: string;
    }) =>
      apiClient.post("/room-swaps", {
        type: values.type,
        partnerId: values.partnerId ?? null,
        targetBedId: values.targetBedId ?? null,
        reason: values.reason || null,
      }),
    onSuccess: () => void invalidate("room-swaps"),
  });
  const acceptSwapMutation = useMutation({
    mutationFn: (swap: RoomSwapView) => apiClient.post(`/room-swaps/${swap.id}/accept`, {}),
    onSuccess: () => void invalidate("room-swaps"),
  });
  const cancelSwapMutation = useMutation({
    mutationFn: (swap: RoomSwapView) => apiClient.post(`/room-swaps/${swap.id}/cancel`, {}),
    onSuccess: () => void invalidate("room-swaps"),
  });
  const approveSwapMutation = useMutation({
    mutationFn: (swap: RoomSwapView) => apiClient.post(`/room-swaps/${swap.id}/approve`, {}),
    onSuccess: () => void invalidate("room-swaps", "allocations", "beds-options"),
  });
  const rejectSwapMutation = useMutation({
    mutationFn: ({ swap, reason }: { swap: RoomSwapView; reason: string }) =>
      apiClient.post(`/room-swaps/${swap.id}/reject`, { reason }),
    onSuccess: () => void invalidate("room-swaps"),
  });

  const allocations: AllocationView[] = (allocationsQuery.data ?? []).map((a) => ({
    ...a,
    studentLabel: studentLabel(a.studentId),
    bedLabel: bedLabelById(a.bedId),
  }));
  const waitlist: WaitlistEntryView[] = (waitlistQuery.data ?? []).map((entry) => ({
    ...entry,
    studentLabel: studentLabel(entry.studentId),
  }));
  const swaps: RoomSwapView[] = (swapsQuery.data ?? []).map((swap) => ({
    ...swap,
    requesterLabel: studentLabel(swap.requesterId),
    partnerLabel: swap.partnerId ? studentLabel(swap.partnerId) : null,
    targetBedLabel: bedLabelById(swap.targetBedId),
  }));

  return (
    <RoleGuard user={me} permission="allocations:read">
      {allocationsQuery.isError ? (
        <ErrorState
          message="Could not load allocations. Please try again."
          onRetry={() => void allocationsQuery.refetch()}
        />
      ) : (
        <AllocationsAdmin
          allocations={allocations}
          students={students}
          vacantBeds={vacantBeds}
          waitlist={waitlist}
          swaps={swaps}
          currentUserId={me?.id ?? ""}
          currentUserRole={me?.role ?? ""}
          canAllocate={me ? hasPermission(me.role, "allocations:create") : false}
          canReviewSwaps={me ? hasPermission(me.role, "room-swaps:approve") : false}
          isLoading={allocationsQuery.isLoading}
          onAssign={(values) => assignMutation.mutate(values)}
          onVacate={(allocation) => vacateMutation.mutate(allocation)}
          onTransfer={(allocation, newBedId) => transferMutation.mutate({ allocation, newBedId })}
          onJoinWaitlist={(values) => joinWaitlistMutation.mutate(values)}
          onCancelWaitlist={(entry) => cancelWaitlistMutation.mutate(entry)}
          onSubmitSwap={(values) => submitSwapMutation.mutate(values)}
          onAcceptSwap={(swap) => acceptSwapMutation.mutate(swap)}
          onCancelSwap={(swap) => cancelSwapMutation.mutate(swap)}
          onApproveSwap={(swap) => approveSwapMutation.mutate(swap)}
          onRejectSwap={(swap, reason) => rejectSwapMutation.mutate({ swap, reason })}
        />
      )}
    </RoleGuard>
  );
}
