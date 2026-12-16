export interface OccupancyCountsView {
  totalBeds: number;
  occupied: number;
  vacant: number;
  reserved: number;
  maintenance: number;
  occupancyRate: number;
}

export interface FeeStatsView {
  invoicedMinor: number;
  collectedMinor: number;
  outstandingMinor: number;
  collectionRate: number;
  overdueCount: number;
  overdueMinor: number;
  byStatus: Record<string, number>;
}

export interface ComplaintStatsView {
  total: number;
  openCount: number;
  breachedCount: number;
  resolvedCount: number;
  avgResolutionHours: number;
  byPriority: Record<string, number>;
}

export interface MessTrendPointView {
  date: string;
  totalExpected: number;
  byMeal: Record<string, number>;
}

export interface ExecutiveOverviewView {
  generatedAt: string;
  windowDays: number;
  occupancy: OccupancyCountsView;
  fees: FeeStatsView;
  complaints: ComplaintStatsView;
  messTrend: MessTrendPointView[];
}

export function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

export function formatINR(minor: number): string {
  return `₹${(minor / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${Math.round(hours / 24)}d ${Math.round(hours % 24)}h`;
}
