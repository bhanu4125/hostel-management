import express from "express";
import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { MemoryKeyValueStore, type KeyValueStore } from "../cache/redis-client.js";
import { rateLimit } from "./rate-limit.js";

function buildApp(store: KeyValueStore, max = 2, windowSeconds = 60) {
  const app = express();
  app.get(
    "/ping",
    rateLimit({
      store,
      max,
      windowSeconds,
      keyGenerator: (req) => req.header("x-api-key") ?? "anonymous",
    }),
    (_req, res) => {
      res.status(200).json({ ok: true });
    },
  );
  return app;
}

describe("rateLimit middleware", () => {
  it("allows up to max requests, then returns the 429 envelope with headers", async () => {
    const request = supertest(buildApp(new MemoryKeyValueStore()));

    const first = await request.get("/ping").expect(200);
    expect(first.headers["x-ratelimit-limit"]).toBe("2");
    expect(first.headers["x-ratelimit-remaining"]).toBe("1");

    const second = await request.get("/ping").expect(200);
    expect(second.headers["x-ratelimit-remaining"]).toBe("0");

    const blocked = await request.get("/ping").expect(429);
    expect(blocked.body).toMatchObject({
      success: false,
      error: { code: "RATE_LIMITED" },
    });
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(Number(blocked.headers["x-ratelimit-reset"])).toBeGreaterThan(
      Math.floor(Date.now() / 1000),
    );
  });

  it("isolates buckets per keyGenerator result", async () => {
    const request = supertest(buildApp(new MemoryKeyValueStore(), 1));
    await request.get("/ping").set("x-api-key", "tenant-a").expect(200);
    await request.get("/ping").set("x-api-key", "tenant-a").expect(429);
    await request.get("/ping").set("x-api-key", "tenant-b").expect(200);
  });

  it("fails open when the store is unavailable", async () => {
    const broken: KeyValueStore = {
      get: async () => {
        throw new Error("down");
      },
      set: async () => {
        throw new Error("down");
      },
      del: async () => {},
      incr: async () => {
        throw new Error("down");
      },
      expire: async () => {},
      ttl: async () => -1,
      keysWithPrefix: async () => [],
    };
    const consoleSpy = (await import("vitest")).vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      await supertest(buildApp(broken)).get("/ping").expect(200);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
