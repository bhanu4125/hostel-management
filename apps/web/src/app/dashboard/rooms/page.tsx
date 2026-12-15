"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ApiClientError, apiClient, type AuthUser } from "@/lib/api-client";
import { InventoryAdmin, type RoomFilters } from "@/components/inventory/InventoryAdmin";
import type {
  BedFormValues,
  BlockFormValues,
  FloorFormValues,
  RoomFormValues,
} from "@/components/inventory/InventoryForms";
import type {
  BedView,
  BlockView,
  FloorView,
  RoomView,
} from "@/components/inventory/inventory-types";

/**
 * Inventory management (blocks/floors/rooms/beds), backed by the Phase 2A
 * inventory APIs. Filters are server-side query params; mutations invalidate
 * the affected query keys.
 */
export default function RoomsPage() {
  const queryClient = useQueryClient();
  const [selectedBlockId, setSelectedBlockId] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [filters, setFilters] = useState<RoomFilters>({ category: "", acType: "", search: "" });

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });

  const blocksQuery = useQuery<BlockView[]>({
    queryKey: ["blocks"],
    queryFn: () => apiClient.get<BlockView[]>("/blocks?page=1&limit=100"),
    enabled: meQuery.data !== undefined,
  });

  const floorsQuery = useQuery<FloorView[]>({
    queryKey: ["floors", selectedBlockId],
    queryFn: () => apiClient.get<FloorView[]>(`/blocks/${selectedBlockId}/floors?page=1&limit=100`),
    enabled: Boolean(selectedBlockId),
  });

  const floorOptionsQuery = useQuery<{ id: string; label: string }[]>({
    queryKey: ["floor-options", blocksQuery.data],
    queryFn: async () => {
      const blocks = blocksQuery.data ?? [];
      const perBlock = await Promise.all(
        blocks.map(async (block) => {
          const blockFloors = await apiClient.get<FloorView[]>(
            `/blocks/${block.id}/floors?page=1&limit=100`,
          );
          return blockFloors.map((floor) => ({
            id: floor.id,
            label: `${block.name} — ${floor.name ?? `Floor ${floor.floorNumber}`}`,
          }));
        }),
      );
      return perBlock.flat();
    },
    enabled: (blocksQuery.data?.length ?? 0) > 0,
  });

  const roomsQuery = useQuery<RoomView[]>({
    queryKey: ["rooms", filters],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (filters.category) params.set("category", filters.category);
      if (filters.acType) params.set("acType", filters.acType);
      if (filters.search) params.set("search", filters.search);
      return apiClient.get<RoomView[]>(`/rooms?${params.toString()}`);
    },
    enabled: meQuery.data !== undefined,
  });

  const bedsQuery = useQuery<BedView[]>({
    queryKey: ["beds", selectedRoomId],
    queryFn: () => apiClient.get<BedView[]>(`/rooms/${selectedRoomId}/beds?page=1&limit=100`),
    enabled: Boolean(selectedRoomId),
  });

  const invalidate = (key: string) => queryClient.invalidateQueries({ queryKey: [key] });

  const createBlock = useMutation({
    mutationFn: (values: BlockFormValues) => apiClient.post("/blocks", values),
    onSuccess: () => invalidate("blocks"),
  });
  const updateBlock = useMutation({
    mutationFn: ({ block, values }: { block: BlockView; values: BlockFormValues }) =>
      apiClient.patch(`/blocks/${block.id}`, values),
    onSuccess: () => invalidate("blocks"),
  });
  const deactivateBlock = useMutation({
    mutationFn: (block: BlockView) => apiClient.delete(`/blocks/${block.id}`),
    onSuccess: () => invalidate("blocks"),
  });
  const createFloor = useMutation({
    mutationFn: ({ blockId, values }: { blockId: string; values: FloorFormValues }) =>
      apiClient.post(`/blocks/${blockId}/floors`, values),
    onSuccess: () => void invalidate("floors"),
  });
  const updateFloor = useMutation({
    mutationFn: ({ floor, values }: { floor: FloorView; values: FloorFormValues }) =>
      apiClient.patch(`/floors/${floor.id}`, values),
    onSuccess: () => void invalidate("floors"),
  });
  const deactivateFloor = useMutation({
    mutationFn: (floor: FloorView) => apiClient.delete(`/floors/${floor.id}`),
    onSuccess: () => void invalidate("floors"),
  });
  const createRoom = useMutation({
    mutationFn: (values: RoomFormValues) => apiClient.post("/rooms", values),
    onSuccess: () => invalidate("rooms"),
  });
  const updateRoom = useMutation({
    mutationFn: ({ room, values }: { room: RoomView; values: RoomFormValues }) =>
      apiClient.patch(`/rooms/${room.id}`, {
        roomNumber: values.roomNumber,
        category: values.category,
        acType: values.acType,
      }),
    onSuccess: () => invalidate("rooms"),
  });
  const deactivateRoom = useMutation({
    mutationFn: (room: RoomView) => apiClient.delete(`/rooms/${room.id}`),
    onSuccess: () => invalidate("rooms"),
  });
  const createBed = useMutation({
    mutationFn: ({ roomId, values }: { roomId: string; values: BedFormValues }) =>
      apiClient.post(`/rooms/${roomId}/beds`, {
        bedNumber: values.bedNumber,
        assetTag: values.assetTag || null,
      }),
    onSuccess: () => void invalidate("beds"),
  });
  const toggleMaintenance = useMutation({
    mutationFn: (bed: BedView) =>
      apiClient.post(`/beds/${bed.id}/maintenance`, {
        locked: bed.status !== "MAINTENANCE",
        reason: bed.status === "MAINTENANCE" ? undefined : "Under repair (via inventory UI)",
      }),
    onSuccess: () => void invalidate("beds"),
  });

  const me = meQuery.data;
  const selectedRoom = roomsQuery.data?.find((room) => room.id === selectedRoomId) ?? null;
  const canManage = me ? hasPermission(me.role, "rooms:create") : false;
  const loadError = blocksQuery.error ?? roomsQuery.error;

  return (
    <RoleGuard user={me} permission="rooms:read">
      {loadError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {loadError instanceof ApiClientError ? loadError.message : "Could not load inventory."}
        </p>
      ) : (
        <InventoryAdmin
          blocks={blocksQuery.data ?? []}
          floors={floorsQuery.data ?? []}
          floorOptions={floorOptionsQuery.data ?? []}
          rooms={roomsQuery.data ?? []}
          selectedBlockId={selectedBlockId}
          selectedRoom={selectedRoom}
          beds={bedsQuery.data ?? []}
          bedsLoading={bedsQuery.isLoading}
          filters={filters}
          onFiltersChange={setFilters}
          canManage={canManage}
          isLoading={blocksQuery.isLoading || roomsQuery.isLoading}
          onSelectBlock={setSelectedBlockId}
          onSelectRoom={(room) => setSelectedRoomId(room.id)}
          onCreateBlock={(values) => createBlock.mutate(values)}
          onUpdateBlock={(block, values) => updateBlock.mutate({ block, values })}
          onDeactivateBlock={(block) => deactivateBlock.mutate(block)}
          onCreateFloor={(blockId, values) => createFloor.mutate({ blockId, values })}
          onUpdateFloor={(floor, values) => updateFloor.mutate({ floor, values })}
          onDeactivateFloor={(floor) => deactivateFloor.mutate(floor)}
          onCreateRoom={(values) => createRoom.mutate(values)}
          onUpdateRoom={(room, values) => updateRoom.mutate({ room, values })}
          onDeactivateRoom={(room) => deactivateRoom.mutate(room)}
          onCreateBed={(roomId, values: BedFormValues) => createBed.mutate({ roomId, values })}
          onToggleMaintenance={(bed) => toggleMaintenance.mutate(bed)}
        />
      )}
    </RoleGuard>
  );
}
