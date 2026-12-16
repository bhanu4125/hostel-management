export type NoticeAudience = "ALL" | "BLOCK" | "FLOOR";

export interface NoticeView {
  id: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  blockId: string | null;
  floorId: string | null;
  isPinned: boolean;
  expiresAt: string | null;
  publishedById: string;
  createdAt: string;
  blockLabel?: string | undefined;
  floorLabel?: string | undefined;
}

export const AUDIENCE_LABELS: Record<NoticeAudience, string> = {
  ALL: "All hostel",
  BLOCK: "Block",
  FLOOR: "Floor",
};
