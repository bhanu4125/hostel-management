export type ComplaintCategory =
  | "ELECTRICAL"
  | "PLUMBING"
  | "HOUSEKEEPING"
  | "FURNITURE"
  | "INTERNET"
  | "CLEANLINESS"
  | "MESS"
  | "NOISE"
  | "OTHER";

export type ComplaintStatus = "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type ComplaintPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface ComplaintRecord {
  id: string;
  studentId: string;
  roomId: string | null;
  blockId: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  assignedToId: string | null;
  slaDueAt: Date | null;
  resolutionNotes: string | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** View enriched with SLA evaluation by the SLA layer (PR #44). */
export interface ComplaintView extends ComplaintRecord {
  slaDueAt: Date | null;
  isBreached: boolean;
  overdueMinutes: number;
  escalationLevel: 0 | 1 | 2 | 3;
}

export interface ComplaintListQuery {
  page: number;
  limit: number;
  studentId?: string;
  roomId?: string;
  blockId?: string;
  category?: ComplaintCategory;
  status?: ComplaintStatus;
  priority?: ComplaintPriority;
  assignedToId?: string;
}

export interface ComplaintListResult {
  complaints: ComplaintRecord[];
  total: number;
}

export interface CreateComplaintInput {
  studentId: string;
  roomId: string | null;
  blockId: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
}

export interface Actor {
  id: string;
  role: string;
}
