import { describe, expect, it, vi } from "vitest";
import { CacheService } from "./cache.service.js";
import { MemoryKeyValueStore, type KeyValueStore } from "./redis-client.js";

class BrokenStore implements KeyValueStore {
  async get(): Promise<string | null> {
    throw new Error("redis is down");
  }
  async set(): Promise<void> {
    throw new Error("redis is down");
  }
  async del(): Promise<void> {}
  async incr(): Promise<number> {
    throw new Error("redis is down");
  }
  async expire(): Promise<void> {}
  async ttl(): Promise<number> {
    return -1;
  }
  async keysWithPrefix(): Promise<string[]> {
    return [];
  }
}

describe("MemoryKeyValueStore", () => {
  it("expires entries after their TTL using the injected clock", async () => {
    let now = 1_000;
    const store = new MemoryKeyValueStore(() => now);
    await store.set("k", "v", 10);
    expect(await store.get("k")).toBe("v");
    now += 10_001;
    expect(await store.get("k")).toBeNull();
    expect(await store.ttl("k")).toBe(-2);
  });

  it("increments counters and arms expiry independently", async () => {
    const store = new MemoryKeyValueStore();
    expect(await store.incr("counter")).toBe(1);
    expect(await store.incr("counter")).toBe(2);
    await store.expire("counter", 30);
    const ttl = await store.ttl("counter");
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(30);
  });

  it("lists only live keys with the requested prefix", async () => {
    let now = 0;
    const store = new MemoryKeyValueStore(() => now);
    await store.set("user:1", "a");
    await store.set("user:2", "b", 5);
    await store.set("room:1", "c");
    now = 6_000;
    expect(await store.keysWithPrefix("user:")).toEqual(["user:1"]);
  });
});

describe("CacheService", () => {
  it("loads once and serves subsequent reads from the cache", async () => {
    const cache = new CacheService(new MemoryKeyValueStore());
    const loader = vi.fn(async () => ({ count: 42 }));
    const first = await cache.getOrSet("answer", loader, 60);
    const second = await cache.getOrSet("answer", loader, 60);
    expect(first).toEqual({ count: 42 });
    expect(second).toEqual({ count: 42 });
    expect(loader).toHaveBeenCalledOnce();
  });

  it("round-trips JSON values and invalidates by key and prefix", async () => {
    const cache = new CacheService(new MemoryKeyValueStore());
    await cache.setJSON("user:1", { name: "Asha" });
    await cache.setJSON("user:2", { name: "Ravi" });
    expect(await cache.getJSON("user:1")).toEqual({ name: "Asha" });

    await cache.invalidatePrefix("user:");
    expect(await cache.getJSON("user:1")).toBeNull();
    expect(await cache.getJSON("user:2")).toBeNull();

    await cache.setJSON("once", 1);
    await cache.invalidate("once");
    expect(await cache.getJSON("once")).toBeNull();
  });

  it("degrades to direct loads when the store is unavailable", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const cache = new CacheService(new BrokenStore());
      const value = await cache.getOrSet("k", async () => "fresh");
      expect(value).toBe("fresh");
      expect(await cache.getJSON("k")).toBeNull();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
