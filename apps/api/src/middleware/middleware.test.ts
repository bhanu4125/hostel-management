import express, { type Express } from "express";
import supertest from "supertest";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "../common/errors.js";
import { errorHandler } from "./error-handler.js";
import { requestLogger } from "./request-logger.js";
import { asyncHandler, validate } from "./validate.js";

/** Minimal app exposing the middleware behaviours under test. */
function buildTestApp(logs: string[]): Express {
  const app = express();
  app.use(express.json());
  app.use(requestLogger({ write: (line) => logs.push(line) }));

  app.post(
    "/echo",
    validate({
      body: z.object({ page: z.coerce.number().int().positive() }),
      query: z.object({ limit: z.coerce.number().int().positive().default(20) }),
    }),
    (req, res) => {
      res.status(200).json({ body: req.body, query: req.query });
    },
  );
  app.get(
    "/fail-app-error",
    asyncHandler(async () => {
      throw new AppError(409, "CONFLICT", "Bed already allocated");
    }),
  );
  app.get("/fail-unknown", () => {
    throw new Error("database password is hunter2");
  });

  app.use(errorHandler);
  return app;
}

describe("validate middleware", () => {
  it("coerces and passes valid input through", async () => {
    const app = buildTestApp([]);
    const response = await supertest(app).post("/echo?limit=5").send({ page: "2" }).expect(200);
    expect(response.body.body).toEqual({ page: 2 });
    expect(response.body.query).toEqual({ limit: 5 });
  });

  it("rejects invalid input with a 422 envelope and Zod issues", async () => {
    const app = buildTestApp([]);
    const response = await supertest(app).post("/echo").send({ page: -1 }).expect(422);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });
});

describe("error handler", () => {
  it("renders AppError status, code and message", async () => {
    const app = buildTestApp([]);
    const response = await supertest(app).get("/fail-app-error").expect(409);
    expect(response.body.error).toMatchObject({
      code: "CONFLICT",
      message: "Bed already allocated",
    });
  });

  it("hides unexpected error details behind a generic 500", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const app = buildTestApp([]);
      const response = await supertest(app).get("/fail-unknown").expect(500);
      expect(response.body.error.code).toBe("INTERNAL_ERROR");
      expect(JSON.stringify(response.body)).not.toContain("hunter2");
    } finally {
      consoleSpy.mockRestore();
    }
  });
});

describe("request logger", () => {
  it("emits one structured line per response and echoes the request id", async () => {
    const logs: string[] = [];
    const app = buildTestApp(logs);
    const response = await supertest(app)
      .get("/fail-app-error")
      .set("x-request-id", "test-correlation-id")
      .expect(409);
    expect(response.headers["x-request-id"]).toBe("test-correlation-id");
    expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0] ?? "{}")).toMatchObject({
      event: "http_request",
      requestId: "test-correlation-id",
      method: "GET",
      statusCode: 409,
    });
  });
});
