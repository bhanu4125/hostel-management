import type { KeyValueStore } from "./redis-client.js";

/**
 * JSON cache on top of the key/value store.
 *
 * Reads degrade gracefully: if the store is unreachable, `getOrSet` falls
 * back to calling the loader directly (uncached) rather than failing the
 * request — a cache outage should slow the API, never break it.
 */
export class CacheService {
  constructor(
    private readonly store: KeyValueStore,
    private readonly defaultTtlSeconds = 60,
  ) {}

  async getOrSet<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds: number = this.defaultTtlSeconds,
  ): Promise<T> {
    try {
      const cached = await this.store.get(key);
      if (cached !== null) {
        return JSON.parse(cached) as T;
      }
    } catch (error) {
      console.error(`Cache read failed for ${key}; loading directly`, error);
    }
    const value = await loader();
    try {
      await this.store.set(key, JSON.stringify(value), ttlSeconds);
    } catch (error) {
      console.error(`Cache write failed for ${key}`, error);
    }
    return value;
  }

  async getJSON<T>(key: string): Promise<T | null> {
    try {
      const cached = await this.store.get(key);
      return cached === null ? null : (JSON.parse(cached) as T);
    } catch {
      return null;
    }
  }

  async setJSON<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    await this.store.set(key, JSON.stringify(value), ttlSeconds ?? this.defaultTtlSeconds);
  }

  async invalidate(key: string): Promise<void> {
    await this.store.del(key);
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    const keys = await this.store.keysWithPrefix(prefix);
    await Promise.all(keys.map((key) => this.store.del(key)));
  }
}
