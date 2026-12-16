import type { NoticeRecord } from "./notices.types.js";

export interface ViewerTarget {
  blockId: string | null;
  floorId: string | null;
}

/**
 * Pure feed visibility: ALL notices reach everyone; BLOCK/FLOOR notices
 * reach residents of that block/floor (resolved from the viewer's active
 * allocation). Expired notices hide unless explicitly requested.
 */
export function isNoticeVisible(
  notice: NoticeRecord,
  target: ViewerTarget | null,
  now: Date,
  includeExpired: boolean,
): boolean {
  if (!includeExpired && notice.expiresAt !== null && notice.expiresAt.getTime() < now.getTime()) {
    return false;
  }
  if (notice.audience === "ALL") return true;
  if (!target) return false;
  if (notice.audience === "BLOCK")
    return target.blockId !== null && notice.blockId === target.blockId;
  return target.floorId !== null && notice.floorId === target.floorId;
}

/** Pinned first, then newest first. */
export function sortFeed(notices: NoticeRecord[]): NoticeRecord[] {
  return [...notices].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}
