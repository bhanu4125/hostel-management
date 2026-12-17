import type { CacheService } from "../../cache/cache.service.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import { buildOverview } from "./executive-analytics.aggregate.js";
import type { ExecutiveAnalyticsRepository } from "./executive-analytics.repository.js";
import type { ExecutiveOverview } from "./executive-analytics.types.js";

export const ANALYTICS_CACHE_TTL_SECONDS = 120;

/**
 * Executive analytics reads, cached in Redis (via CacheService) for two
 * minutes per window size — dashboards poll this endpoint, the underlying
 * ledgers change far less often. `refresh=true` busts the key.
 */
export class ExecutiveAnalyticsService {
  constructor(
    private readonly repository: ExecutiveAnalyticsRepository,
    private readonly cache: CacheService,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Drop every cached overview window (mutation modules call this). */
  async invalidate(): Promise<void> {
    await this.cache.invalidatePrefix("analytics:");
  }

  async getOverview(days: number, options: { refresh?: boolean } = {}): Promise<ExecutiveOverview> {
    const key = `analytics:overview:${days}`;
    if (options.refresh) await this.cache.invalidate(key);
    return this.cache.getOrSet<ExecutiveOverview>(
      key,
      async () => {
        const now = this.now();
        const today = dateOnly(now);
        const from = new Date(today.getTime() - (days - 1) * 86_400_000);
        const toExclusive = new Date(today.getTime() + 86_400_000);
        const snapshot = await this.repository.getSnapshot(from, toExclusive);
        return buildOverview(snapshot, days, now);
      },
      ANALYTICS_CACHE_TTL_SECONDS,
    );
  }
}
