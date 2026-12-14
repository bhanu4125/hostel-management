import { createClient, type RedisClientType } from "redis";

/**
 * Minimal key/value port used by both the cache service and the rate
 * limiter. Two adapters implement it: Redis (production, via `redis-client`)
 * and an in-process memory store (development, tests, and graceful
 * degradation when REDIS_URL is unset).
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  incr(key: string): Promise<number>;
  expire(key: string, ttlSeconds: number): Promise<void>;
  ttl(key: string): Promise<number>;
  keysWithPrefix(prefix: string): Promise<string[]>;
}

interface MemoryEntry {
  value: string;
  expiresAt: number | null;
}

export class MemoryKeyValueStore implements KeyValueStore {
  private readonly entries = new Map<string, MemoryEntry>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  private liveEntry(key: string): MemoryEntry | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry;
  }

  async get(key: string): Promise<string | null> {
    return this.liveEntry(key)?.value ?? null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    this.entries.set(key, {
      value,
      expiresAt: ttlSeconds ? this.now() + ttlSeconds * 1000 : null,
    });
  }

  async del(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async incr(key: string): Promise<number> {
    const entry = this.liveEntry(key);
    if (!entry) {
      this.entries.set(key, { value: "1", expiresAt: null });
      return 1;
    }
    const next = Number(entry.value) + 1;
    entry.value = String(next);
    return next;
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    const entry = this.liveEntry(key);
    if (entry) {
      entry.expiresAt = this.now() + ttlSeconds * 1000;
    }
  }

  async ttl(key: string): Promise<number> {
    const entry = this.liveEntry(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - this.now()) / 1000));
  }

  async keysWithPrefix(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix) && this.liveEntry(key)) {
        keys.push(key);
      }
    }
    return keys;
  }
}

/**
 * Redis-backed store. The client connects lazily on first use so importing
 * the module (e.g. in tests that inject the memory store) never opens a
 * socket, and an unreachable Redis surfaces as an error to callers —
 * the cache service degrades to direct loads instead of failing requests.
 */
export class RedisKeyValueStore implements KeyValueStore {
  private clientPromise: Promise<RedisClientType> | null = null;

  constructor(private readonly url: string) {}

  private client(): Promise<RedisClientType> {
    if (!this.clientPromise) {
      const client = createClient({ url: this.url }) as RedisClientType;
      client.on("error", (error: Error) => {
        console.error("Redis client error", error.message);
      });
      this.clientPromise = client.connect().then(() => client);
    }
    return this.clientPromise;
  }

  async get(key: string): Promise<string | null> {
    return (await this.client()).get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const client = await this.client();
    if (ttlSeconds) {
      await client.set(key, value, { EX: ttlSeconds });
    } else {
      await client.set(key, value);
    }
  }

  async del(key: string): Promise<void> {
    await (await this.client()).del(key);
  }

  async incr(key: string): Promise<number> {
    return (await this.client()).incr(key);
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await (await this.client()).expire(key, ttlSeconds);
  }

  async ttl(key: string): Promise<number> {
    return (await this.client()).ttl(key);
  }

  async keysWithPrefix(prefix: string): Promise<string[]> {
    const client = await this.client();
    const keys: string[] = [];
    for await (const key of client.scanIterator({
      MATCH: `${prefix}*`,
      COUNT: 100,
    })) {
      keys.push(key);
    }
    return keys;
  }

  async disconnect(): Promise<void> {
    if (this.clientPromise) {
      const client = await this.clientPromise;
      await client.quit();
      this.clientPromise = null;
    }
  }
}

/** Redis when a URL is configured, in-memory otherwise (dev/test default). */
export function createKeyValueStore(redisUrl?: string): KeyValueStore {
  return redisUrl ? new RedisKeyValueStore(redisUrl) : new MemoryKeyValueStore();
}
