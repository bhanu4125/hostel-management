"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { hasPermission } from "@hms/shared";
import { GalleryGrid, type GalleryPhoto } from "@/components/gallery/GalleryGrid";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { ErrorState } from "@/components/ui/ErrorState";
import { apiClient, type AuthUser } from "@/lib/api-client";

/** Hostel photo wall: everyone browses; wardens/admins curate (API-enforced). */
export default function GalleryPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;
  const canCurate = me
    ? hasPermission(me.role, "files:create") && (me.role === "WARDEN" || me.role === "ADMIN")
    : false;

  const galleryQuery = useQuery<GalleryPhoto[]>({
    queryKey: ["gallery"],
    queryFn: () => apiClient.get<GalleryPhoto[]>("/files/gallery?page=1&limit=60"),
    enabled: me !== undefined,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["gallery"] });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("entityType", "Gallery");
      return apiClient.upload("/files", formData);
    },
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/files/${id}`),
    onSuccess: invalidate,
  });

  return (
    <RoleGuard user={me} permission="files:read">
      <main className="flex flex-col gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Gallery</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Moments from hostel life — festivals, mess specials and sports days.
          </p>
        </div>
        {galleryQuery.isError ? (
          <ErrorState
            message="Could not load the gallery. Please try again."
            onRetry={() => void galleryQuery.refetch()}
          />
        ) : (
          <GalleryGrid
            photos={galleryQuery.data ?? []}
            canCurate={canCurate}
            isLoading={galleryQuery.isLoading}
            onUpload={(file) => uploadMutation.mutate(file)}
            onDelete={(id) => deleteMutation.mutate(id)}
          />
        )}
      </main>
    </RoleGuard>
  );
}
