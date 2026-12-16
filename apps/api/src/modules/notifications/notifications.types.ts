export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: Date;
}

export type NotificationView = NotificationRecord;

export interface NotifyInput {
  userId: string;
  title: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
}

export interface Actor {
  id: string;
  role: string;
}
