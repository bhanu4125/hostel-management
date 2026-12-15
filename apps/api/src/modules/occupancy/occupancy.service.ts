import type { CacheService } from "../../cache/cache.service.js";
import { buildHeatmap, toSummary } from "./occupancy.aggregate.js";
import type { OccupancyRepository } from "./occupancy.repository.js";
import type { OccupancyHeatmap, OccupancySummary } from "./occupancy.types.js";

export const OCCUPANCY_CACHE_TTL_SECONDS = 60;
const SUMMARY_KEY = "occupancy:summary";
const HEATMAP_KEY = "occupancy:heatmap";

/**
 * Occupancy reads with Redis-backed caching (CacheService over the shared
 * key/value store; degrades to direct loads when Redis is unreachable).
 * Results are cached for 60s; `refresh=true` invalidates first, and
 * `invalidate()` lets mutation modules drop the keys explicitly.
 */
export class OccupancyService {
  constructor(
    private readonly repository: OccupancyRepository,
    private readonly cache: CacheService,
  ) {}

  async getSummary(options: { refresh?: boolean } = {}): Promise<OccupancySummary> {
    if (options.refresh) await this.cache.invalidate(SUMMARY_KEY);
    return this.cache.getOrSet<OccupancySummary>(
      SUMMARY_KEY,
      async () => toSummary(buildHeatmap(await this.repository.getSnapshot())),
      OCCUPANCY_CACHE_TTL_SECONDS,
    );
  }

  async getHeatmap(options: { refresh?: boolean } = {}): Promise<OccupancyHeatmap> {
    if (options.refresh) await this.cache.invalidate(HEATMAP_KEY);
    return this.cache.getOrSet<OccupancyHeatmap>(
      HEATMAP_KEY,
      async () => buildHeatmap(await this.repository.getSnapshot()),
      OCCUPANCY_CACHE_TTL_SECONDS,
    );
  }

  async invalidate(): Promise<void> {
    await this.cache.invalidatePrefix("occupancy:");
  }
}
