"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { NoticeBoard, type CreateNoticeValues } from "@/components/notices/NoticeBoard";
import type { NoticeView } from "@/components/notices/notice-types";

interface BlockRow {
  id: string;
  name: string;
}
interface FloorRow {
  id: string;
  floorNumber: number;
  name: string | null;
}

/** Noticeboard container: targeted feed for every role, publish controls for wardens. */
export default function NoticesPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;
  const canPublish = me ? hasPermission(me.role, "notices:create") : false;

  const noticesQuery = useQuery<NoticeView[]>({
    queryKey: ["notices-feed"],
    queryFn: () => apiClient.get<NoticeView[]>("/notices"),
    enabled: me !== undefined,
  });

  const blocksQuery = useQuery<BlockRow[]>({
    queryKey: ["notices-blocks"],
    queryFn: () => apiClient.get<BlockRow[]>("/blocks?page=1&limit=100"),
    enabled: canPublish,
  });
  const floorsQueries = useQueries({
    queries: (blocksQuery.data ?? []).map((block) => ({
      queryKey: ["notices-floors", block.id],
      queryFn: () => apiClient.get<FloorRow[]>(`/blocks/${block.id}/floors?page=1&limit=100`),
      enabled: canPublish,
    })),
  });

  const blocks = useMemo(
    () => (blocksQuery.data ?? []).map((b) => ({ id: b.id, label: b.name })),
    [blocksQuery.data],
  );
  const floors = useMemo(() => {
    const blockName = new Map((blocksQuery.data ?? []).map((b) => [b.id, b.name]));
    return floorsQueries.flatMap((q, i) => {
      const block = blocksQuery.data?.[i];
      return (q.data ?? []).map((f) => ({
        id: f.id,
        label: `${block ? (blockName.get(block.id) ?? "") : ""} — ${f.name ?? `Floor ${f.floorNumber}`}`,
      }));
    });
  }, [blocksQuery.data, floorsQueries]);

  const blockLabelById = useMemo(() => new Map(blocks.map((b) => [b.id, b.label])), [blocks]);
  const floorLabelById = useMemo(() => new Map(floors.map((f) => [f.id, f.label])), [floors]);

  const notices: NoticeView[] = useMemo(
    () =>
      (noticesQuery.data ?? []).map((n) => ({
        ...n,
        blockLabel: n.blockId ? blockLabelById.get(n.blockId) : undefined,
        floorLabel: n.floorId ? floorLabelById.get(n.floorId) : undefined,
      })),
    [noticesQuery.data, blockLabelById, floorLabelById],
  );

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notices-feed"] });

  const createMutation = useMutation({
    mutationFn: (values: CreateNoticeValues) =>
      apiClient.post("/notices", {
        title: values.title,
        body: values.body,
        audience: values.audience,
        blockId: values.blockId ?? null,
        floorId: values.floorId ?? null,
        isPinned: values.isPinned,
        expiresAt: values.expiresAt ?? null,
      }),
    onSuccess: invalidate,
  });
  const pinMutation = useMutation({
    mutationFn: (notice: NoticeView) =>
      apiClient.patch(`/notices/${notice.id}`, { isPinned: !notice.isPinned }),
    onSuccess: invalidate,
  });
  const deleteMutation = useMutation({
    mutationFn: (notice: NoticeView) => apiClient.delete(`/notices/${notice.id}`),
    onSuccess: invalidate,
  });

  return (
    <RoleGuard user={me} permission="notices:read">
      {noticesQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the noticeboard.
        </p>
      ) : (
        <NoticeBoard
          notices={notices}
          blocks={blocks}
          floors={floors}
          canPublish={canPublish}
          isLoading={noticesQuery.isLoading}
          onCreate={(values) => createMutation.mutate(values)}
          onTogglePin={(notice) => pinMutation.mutate(notice)}
          onDelete={(notice) => deleteMutation.mutate(notice)}
        />
      )}
    </RoleGuard>
  );
}
