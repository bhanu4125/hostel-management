import type { NextFunction, Request, Response } from "express";
import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { MetricsService, normalizePath } from "./metrics.service.js";
import { createMetricsRouter } from "./metrics.routes.js";

describe("normalizePath", () => {
  it("collapses uuid and numeric id segments", () => {
    expect(normalizePath("/api/v1/users/550e8400-e29b-41d4-a716-446655440001")).toBe(
      "/api/v1/users/:id",
    );
    expect(normalizePath("/api/v1/users/42/role")).toBe("/api/v1/users/:id/role");
    expect(normalizePath("/api/v1/users")).toBe("/api/v1/users");
  });
});

describe("MetricsService", () => {
  it("aggregates totals by status class and route with latency stats", () => {
    const service = new MetricsService(() => 1_700_000_000_000);
    service.record({
      method: "GET",
      path: "/users/550e8400-e29b-41d4-a716-446655440001",
      statusCode: 200,
      durationMs: 10,
    });
    service.record({
      method: "GET",
      path: "/users/650e8400-e29b-41d4-a716-446655440001",
      statusCode: 200,
      durationMs: 30,
    });
    service.record({ method: "POST", path: "/users", statusCode: 500, durationMs: 5 });

    const snapshot = service.snapshot();
    expect(snapshot.requestsTotal).toBe(3);
    expect(snapshot.byStatusClass).toEqual({ "2xx": 2, "5xx": 1 });
    const getRoute = snapshot.routes.find((r) => r.method === "GET");
    expect(getRoute).toMatchObject({
      path: "/users/:id",
      requests: 2,
      errors: 0,
      totalDurationMs: 40,
      maxDurationMs: 30,
      avgDurationMs: 20,
    });
    const postRoute = snapshot.routes.find((r) => r.method === "POST");
    expect(postRoute?.errors).toBe(1);
    expect(snapshot.generatedAt).toBe("2023-11-14T22:13:20.000Z");
    expect(snapshot.memory.rssBytes).toBeGreaterThan(0);
  });
});

describe("metrics endpoint", () => {
  it("records requests via middleware and serves the snapshot to admins only", async () => {
    const service = new MetricsService();
    const stubAuth = (req: Request, _res: Response, next: NextFunction) => {
      const role = req.header("x-test-role");
      if (role) {
        req.user = {
          id: "admin-1",
          email: "a@example.com",
          fullName: "Admin",
          role: role as "ADMIN",
        };
      }
      next();
    };
    const app = createApp({
      metricsMiddleware: service.middleware(),
      metricsRouter: createMetricsRouter(service, stubAuth),
    });

    await supertest(app).get("/api/v1/somewhere/550e8400-e29b-41d4-a716-446655440001").expect(404);
    await supertest(app).get("/api/v1/somewhere/650e8400-e29b-41d4-a716-446655440001").expect(404);

    // Students (and anonymous) cannot read metrics.
    await supertest(app).get("/api/v1/metrics").expect(401);
    await supertest(app).get("/api/v1/metrics").set("x-test-role", "STUDENT").expect(403);

    const response = await supertest(app).get("/metrics").set("x-test-role", "ADMIN").expect(200);
    const data = (
      response.body as {
        data: { requestsTotal: number; routes: Array<{ path: string; requests: number }> };
      }
    ).data;
    expect(data.requestsTotal).toBe(2);
    expect(data.routes).toEqual([
      expect.objectContaining({ path: "/api/v1/somewhere/:id", requests: 2 }),
    ]);
  });
});
