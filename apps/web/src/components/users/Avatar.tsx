"use client";

import { useState } from "react";
import { tokenStore } from "@/lib/token-store";

const API_BASE = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000/api/v1";

export interface AvatarProps {
  userId: string;
  fullName: string;
  /** When set, the avatar photo is requested from the API (token via query, like the SSE stream). */
  avatarFileId?: string | null | undefined;
  size?: "sm" | "md";
}

/** Initials are derived from the display name for the no-photo fallback. */
export function initialsOf(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * User avatar: photo when the user has one, initials disc otherwise. Any
 * load failure (expired token, deleted file) falls back to initials rather
 * than rendering a broken image.
 */
export function Avatar({ userId, fullName, avatarFileId, size = "md" }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const dimensions = size === "sm" ? "h-7 w-7 text-[11px]" : "h-9 w-9 text-xs";

  if (avatarFileId && !failed) {
    const token = tokenStore.getAccessToken();
    const suffix = token ? `?accessToken=${encodeURIComponent(token)}` : "";
    return (
      <img
        src={`${API_BASE}/files/avatar/${userId}/content${suffix}`}
        alt={`${fullName}'s avatar`}
        className={`${dimensions} shrink-0 rounded-full border border-hairline object-cover`}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      aria-label={fullName}
      role="img"
      className={`${dimensions} flex shrink-0 items-center justify-center rounded-full border border-hairline bg-surface-secondary font-semibold text-ink`}
    >
      {initialsOf(fullName) || "?"}
    </span>
  );
}
