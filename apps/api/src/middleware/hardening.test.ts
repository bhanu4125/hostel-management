import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { parseCorsOrigins } from "../config/env.js";
import { createGracefulShutdown } from "../shutdown.js";
import type { Server } from "node:http";

describe("security headers (Helmet)", () => {
  it("sets defensive headers and hides Express", async () => {
    const app = createApp();
    const res = await supertest(app).get("/health").expect(200);
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBeDefined();
    expect(res.headers["content-security-policy"]).toBeDefined();
  });
});

describe("strict CORS", () => {
  const app = createApp({ corsOrigins: ["http://localhost:3000"] });

  it("allows listed origins on preflight", async () => {
    const res = await supertest(app)
      .options("/api/v1/auth/login")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,authorization");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
  });

  it("does not grant unlisted origins", async () => {
    const res = await supertest(app)
      .options("/api/v1/auth/login")
      .set("Origin", "https://evil.example.com")
      .set("Access-Control-Request-Method", "POST");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("parses comma-separated origins with a localhost default", () => {
    expect(parseCorsOrigins("https://a.example, https://b.example ")).toEqual([
      "https://a.example",
      "https://b.example",
    ]);
    expect(parseCorsOrigins(undefined)).toEqual(["http://localhost:3000"]);
    expect(parseCorsOrigins("")).toEqual(["http://localhost:3000"]);
  });
});

describe("request ID tracing", () => {
  it("generates a UUID request id when absent", async () => {
    const app = createApp();
    const res = await supertest(app).get("/health").expect(200);
    expect(res.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("echoes a caller-supplied request id", async () => {
    const app = createApp();
    const res = await supertest(app).get("/health").set("x-request-id", "trace-123").expect(200);
    expect(res.headers["x-request-id"]).toBe("trace-123");
  });
});

describe("graceful shutdown", () => {
  it("drains, disconnects, and exits 0 (idempotently)", async () => {
    let closed = false;
    const fakeServer = {
      close: (cb: () => void) => {
        closed = true;
        cb();
      },
      closeAllConnections: () => undefined,
    } as unknown as Server;
    let disconnected = false;
    const exits: number[] = [];
    const shutdown = createGracefulShutdown(fakeServer, {
      timeoutMs: 50,
      disconnect: async () => {
        disconnected = true;
      },
      exit: (code) => exits.push(code),
      log: () => undefined,
    });

    await shutdown("SIGTERM");
    await shutdown("SIGINT"); // second signal is a no-op
    expect(closed).toBe(true);
    expect(disconnected).toBe(true);
    expect(exits).toEqual([0]);
  });

  it("force-closes connections when the drain times out", async () => {
    let forceClosed = false;
    const fakeServer = {
      close: () => undefined, // never drains
      closeAllConnections: () => {
        forceClosed = true;
      },
    } as unknown as Server;
    const exits: number[] = [];
    const shutdown = createGracefulShutdown(fakeServer, {
      timeoutMs: 20,
      disconnect: async () => undefined,
      exit: (code) => exits.push(code),
      log: () => undefined,
    });

    await shutdown("SIGINT");
    expect(forceClosed).toBe(true);
    expect(exits).toEqual([0]);
  });
});
