"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { RollcallSheet } from "@/components/rollcall/RollcallSheet";
import type {
  AttendanceRecordView,
  AttendanceStatus,
  ResidentRow,
  RollcallSummaryView,
} from "@/components/rollcall/rollcall-types";
import { toISODate } from "@/components/mess/mess-types";

interface BlockRow {
  id: string;
  name: string;
}
interface FloorRow {
  id: string;
  blockId: string;
  floorNumber: number;
  name: string | null;
}
interface RoomRow {
  id: string;
  floorId: string;
  roomNumber: string;
}
interface BedRow {
  id: string;
  bedNumber: string;
}
interface AllocationRow {
  studentId: string;
  bedId: string;
}
interface UserRow {
  id: string;
  fullName: string;
  email: string;
}

/** Night roll-call container: floor residents assembled from allocations→beds→rooms. */
export default function RollcallPage() {
  const queryClient = useQueryClient();
  const today = useMemo(() => toISODate(new Date()), []);
  const [date, setDate] = useState(today);
  const [floorId, setFloorId] = useState("");

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;

  const blocksQuery = useQuery<BlockRow[]>({
    queryKey: ["rollcall-blocks"],
    queryFn: () => apiClient.get<BlockRow[]>("/blocks?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const floorsQueries = useQueries({
    queries: (blocksQuery.data ?? []).map((block) => ({
      queryKey: ["rollcall-floors", block.id],
      queryFn: () => apiClient.get<FloorRow[]>(`/blocks/${block.id}/floors?page=1&limit=100`),
      enabled: me !== undefined,
    })),
  });

  const floors = useMemo(() => {
    const blockName = new Map((blocksQuery.data ?? []).map((b) => [b.id, b.name]));
    return floorsQueries.flatMap((q, i) =>
      (q.data ?? []).map((f) => ({
        id: f.id,
        label: `${blockName.get(floorBlockId(f, blocksQuery.data?.[i]?.id ?? "")) ?? ""} — ${f.name ?? `Floor ${f.floorNumber}`}`,
      })),
    );
    function floorBlockId(f: FloorRow, fallback: string): string {
      return f.blockId ?? fallback;
    }
  }, [blocksQuery.data, floorsQueries]);

  const effectiveFloorId = floorId || floors[0]?.id || "";

  const roomsQuery = useQuery<RoomRow[]>({
    queryKey: ["rollcall-rooms"],
    queryFn: () => apiClient.get<RoomRow[]>("/rooms?page=1&limit=100"),
    enabled: me !== undefined,
  });
  const bedsQueries = useQueries({
    queries: (roomsQuery.data ?? []).map((room) => ({
      queryKey: ["rollcall-beds", room.id],
      queryFn: () => apiClient.get<BedRow[]>(`/rooms/${room.id}/beds?page=1&limit=100`),
      enabled: me !== undefined,
    })),
  });
  const allocationsQuery = useQuery<AllocationRow[]>({
    queryKey: ["rollcall-allocations"],
    queryFn: () => apiClient.get<AllocationRow[]>("/allocations?page=1&limit=100&status=ACTIVE"),
    enabled: me !== undefined,
  });
  const usersQuery = useQuery<UserRow[]>({
    queryKey: ["rollcall-students"],
    queryFn: () => apiClient.get<UserRow[]>("/users?page=1&limit=100&role=STUDENT"),
    enabled: me !== undefined,
  });

  const recordsQuery = useQuery<AttendanceRecordView[]>({
    queryKey: ["rollcall-records", date, effectiveFloorId],
    queryFn: () =>
      apiClient.get<AttendanceRecordView[]>(
        `/night-rollcall?date=${date}${effectiveFloorId ? `&floorId=${effectiveFloorId}` : ""}`,
      ),
    enabled: Boolean(effectiveFloorId),
  });
  const summaryQuery = useQuery<RollcallSummaryView>({
    queryKey: ["rollcall-summary", date, effectiveFloorId],
    queryFn: () =>
      apiClient.get<RollcallSummaryView>(
        `/night-rollcall/summary?date=${date}${effectiveFloorId ? `&floorId=${effectiveFloorId}` : ""}`,
      ),
    enabled: Boolean(effectiveFloorId),
  });

  const residents: ResidentRow[] = useMemo(() => {
    const bedToRoom = new Map<string, RoomRow>();
    (roomsQuery.data ?? []).forEach((room, roomIndex) => {
      for (const bed of bedsQueries[roomIndex]?.data ?? []) {
        bedToRoom.set(bed.id, room);
      }
    });
    const bedNumber = new Map<string, string>();
    (roomsQuery.data ?? []).forEach((room, roomIndex) => {
      for (const bed of bedsQueries[roomIndex]?.data ?? []) bedNumber.set(bed.id, bed.bedNumber);
    });
    const userById = new Map((usersQuery.data ?? []).map((u) => [u.id, u]));
    const rows: ResidentRow[] = [];
    for (const allocation of allocationsQuery.data ?? []) {
      const room = bedToRoom.get(allocation.bedId);
      if (!room || room.floorId !== effectiveFloorId) continue;
      const user = userById.get(allocation.studentId);
      rows.push({
        studentId: allocation.studentId,
        label: user ? `${user.fullName} (${user.email})` : allocation.studentId,
        roomLabel: `Room ${room.roomNumber} · Bed ${bedNumber.get(allocation.bedId) ?? "?"}`,
      });
    }
    return rows;
  }, [allocationsQuery.data, bedsQueries, effectiveFloorId, roomsQuery.data, usersQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (entries: { studentId: string; status: AttendanceStatus }[]) =>
      apiClient.post("/night-rollcall/batch", { date, floorId: effectiveFloorId, entries }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rollcall-records"] }),
        queryClient.invalidateQueries({ queryKey: ["rollcall-summary"] }),
      ]),
  });

  return (
    <RoleGuard user={me} permission="attendance:read">
      {recordsQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load roll-call records.
        </p>
      ) : (
        <RollcallSheet
          key={`${date}:${effectiveFloorId}`}
          floors={floors}
          floorId={effectiveFloorId}
          date={date}
          residents={residents}
          records={recordsQuery.data ?? []}
          summary={summaryQuery.data ?? null}
          isLoading={recordsQuery.isLoading || allocationsQuery.isLoading}
          onFloorChange={setFloorId}
          onDateChange={setDate}
          onSave={(entries) => saveMutation.mutate(entries)}
        />
      )}
    </RoleGuard>
  );
}
