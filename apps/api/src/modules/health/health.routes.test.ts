import supertest from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { getHealthStatus } from "./health.service.js";

const request = supertest(createApp());

describe("GET /health", () => {
  it("returns the success envelope with a liveness payload", async () => {
    const response = await request.get("/health").expect(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { status: "ok" },
    });
    expect(typeof response.body.data.timestamp).toBe("string");
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("is also mounted under /api/v1", async () => {
    await request.get("/api/v1/health").expect(200);
  });

  it("returns the error envelope for unknown routes", async () => {
    const response = await request.get("/no-such-route").expect(404);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" },
    });
  });
});

describe("getHealthStatus", () => {
  it("is deterministic for a fixed clock and environment", () => {
    const status = getHealthStatus("test", new Date("2026-01-01T00:00:00Z"));
    expect(status.status).toBe("ok");
    expect(status.environment).toBe("test");
    expect(status.timestamp).toBe("2026-01-01T00:00:00.000Z");
    expect(status.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });
});
