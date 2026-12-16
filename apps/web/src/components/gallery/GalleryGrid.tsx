"use client";

import { useRef, useState } from "react";
import { tokenStore } from "@/lib/token-store";

const API_BASE = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000/api/v1";

export interface GalleryPhoto {
  id: string;
  filename: string;
  mimeType: string;
  createdAt: string;
}

export interface GalleryGridProps {
  photos: GalleryPhoto[];
  /** Wardens/admins curate the wall; students only browse. */
  canCurate: boolean;
  isLoading?: boolean;
  onUpload?: (file: File) => void;
  onDelete?: (id: string) => void;
}

/**
 * Hostel photo wall: newest first, token-authenticated image URLs (same
 * query-token pattern as avatars/SSE). Failed images degrade to a labelled
 * tile instead of a broken-image icon.
 */
export function GalleryGrid({
  photos,
  canCurate,
  isLoading = false,
  onUpload,
  onDelete,
}: GalleryGridProps) {
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  function photoSrc(id: string): string {
    const token = tokenStore.getAccessToken();
    const suffix = token ? `?accessToken=${encodeURIComponent(token)}` : "";
    return `${API_BASE}/files/${id}/content${suffix}`;
  }

  function handleFileChosen(event: React.ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    if (file && onUpload) onUpload(file);
    event.target.value = "";
  }

  return (
    <section aria-label="Hostel gallery" className="flex flex-col gap-4">
      {canCurate && onUpload ? (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            aria-label="Choose a gallery photo"
            onChange={handleFileChosen}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-sm border border-hairline px-3 py-1.5 text-sm font-medium hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
          >
            Add photo
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-ink-muted">Loading photos…</p>
      ) : photos.length === 0 ? (
        <p className="rounded-sm border border-dashed border-hairline px-4 py-10 text-center text-sm text-ink-muted">
          No photos on the wall yet. Wardens can add the first ones.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo) => (
            <li key={photo.id} className="overflow-hidden rounded-md border border-hairline">
              {failedIds.has(photo.id) ? (
                <div className="flex aspect-[4/3] items-center justify-center bg-surface-secondary px-2 text-center text-xs text-ink-muted">
                  {photo.filename}
                </div>
              ) : (
                <img
                  src={photoSrc(photo.id)}
                  alt={photo.filename}
                  className="aspect-[4/3] w-full object-cover"
                  onError={() => setFailedIds((current) => new Set(current).add(photo.id))}
                />
              )}
              <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                <span className="truncate text-xs text-ink-muted">
                  {new Date(photo.createdAt).toLocaleDateString()}
                </span>
                {canCurate && onDelete ? (
                  <button
                    type="button"
                    aria-label={`Remove ${photo.filename}`}
                    onClick={() => onDelete(photo.id)}
                    className="text-xs font-medium text-danger hover:text-danger"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
