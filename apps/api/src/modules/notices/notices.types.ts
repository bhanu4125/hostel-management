export type NoticeAudience = "ALL" | "BLOCK" | "FLOOR";

export interface NoticeRecord {
  id: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  blockId: string | null;
  floorId: string | null;
  isPinned: boolean;
  expiresAt: Date | null;
  publishedById: string;
  createdAt: Date;
  updatedAt: Date;
}

export type NoticeView = NoticeRecord;

export interface CreateNoticeInput {
  title: string;
  body: string;
  audience: NoticeAudience;
  blockId: string | null;
  floorId: string | null;
  isPinned: boolean;
  expiresAt: Date | null;
}

export interface UpdateNoticeCommand {
  title?: string | undefined;
  body?: string | undefined;
  audience?: NoticeAudience | undefined;
  blockId?: string | null | undefined;
  floorId?: string | null | undefined;
  isPinned?: boolean | undefined;
  expiresAt?: Date | null | undefined;
}

export interface Actor {
  id: string;
  role: string;
}
