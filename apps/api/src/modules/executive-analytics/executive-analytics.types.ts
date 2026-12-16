import type { ComplaintPriority, ComplaintStatus } from "../complaints/complaints.types.js";
import type { FeeInvoiceStatus } from "../fee-invoices/fee-invoices.types.js";
import type { HeadcountSnapshot } from "../mess-headcount/mess-headcount.types.js";
import type { MealType } from "../mess-menus/mess-menus.types.js";
import type { OccupancySnapshot, OccupancyCounts } from "../occupancy/occupancy.types.js";

export interface FeeStats {
  invoicedMinor: number;
  collectedMinor: number;
  outstandingMinor: number;
  collectionRate: number;
  overdueCount: number;
  overdueMinor: number;
  byStatus: Record<FeeInvoiceStatus, number>;
}

export interface ComplaintStats {
  total: number;
  openCount: number;
  breachedCount: number;
  resolvedCount: number;
  avgResolutionHours: number;
  byPriority: Record<ComplaintPriority, number>;
}

export interface MessTrendPoint {
  date: string;
  totalExpected: number;
  byMeal: Record<MealType, number>;
}

export interface ExecutiveOverview {
  generatedAt: string;
  windowDays: number;
  occupancy: OccupancyCounts;
  fees: FeeStats;
  complaints: ComplaintStats;
  messTrend: MessTrendPoint[];
}

export interface InvoiceSnapshotRow {
  rentMinor: number;
  messMinor: number;
  rebateMinor: number;
  lateFineMinor: number;
  paidMinor: number;
  dueDate: Date;
  status: FeeInvoiceStatus;
}

export interface ComplaintSnapshotRow {
  priority: ComplaintPriority;
  status: ComplaintStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  slaDueAt: Date | null;
}

export interface AnalyticsSnapshot {
  occupancy: OccupancySnapshot;
  invoices: InvoiceSnapshotRow[];
  complaints: ComplaintSnapshotRow[];
  messDays: { date: string; snapshot: HeadcountSnapshot }[];
}
