import type { OccupancyCountsView } from "@/components/analytics/analytics-types";

export interface OccupancyFloorView {
  floorId: string;
  floorNumber: number;
  name: string;
  counts: OccupancyCountsView;
}

export interface OccupancyBlockView {
  blockId: string;
  blockName: string;
  counts: OccupancyCountsView;
  floors: OccupancyFloorView[];
}

export interface OccupancyResponse {
  generatedAt: string;
  totals: OccupancyCountsView;
  byCategory: Record<string, OccupancyCountsView>;
  blocks: OccupancyBlockView[];
}

export interface RoomSummary {
  id: string;
  roomNumber: string;
  category: string;
  acType: string;
  capacity: number;
  isActive: boolean;
  bedCounts: {
    total: number;
    vacant: number;
    occupied: number;
    reserved: number;
    maintenance: number;
  };
}

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  studentId: string;
  amountMinor: number;
  paidMinor: number;
  balanceMinor: number;
  dueDate: string | null;
  status: string;
  effectiveStatus: string;
  createdAt: string;
}

export interface AllocationSummary {
  id: string;
  studentId: string;
  bedId: string;
  status: string;
  startDate: string;
  endDate: string | null;
  createdAt: string;
}

export interface GatePassSummary {
  id: string;
  studentId: string;
  type: string;
  reason: string;
  destination: string | null;
  exitAt: string;
  expectedReturnAt: string;
  actualReturnAt: string | null;
  status: string;
  checkedOutAt: string | null;
}

export interface NoticeSummary {
  id: string;
  title: string;
  body: string;
  audience: string;
  isPinned: boolean;
  createdAt: string;
  expiresAt: string | null;
}

export interface ComplaintSummary {
  id: string;
  title: string;
  category: string;
  status: string;
  priority: string;
  slaDueAt: string | null;
  isBreached?: boolean;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorId: string | null;
  actorName?: string | null;
  action: string;
  entity: string;
  createdAt: string;
}

/** True when the given ISO date falls on the local calendar day of `now`. */
export function isToday(iso: string | null | undefined, now = new Date()): boolean {
  if (!iso) return false;
  return new Date(iso).toDateString() === now.toDateString();
}

export function relativeTime(iso: string, now = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}
