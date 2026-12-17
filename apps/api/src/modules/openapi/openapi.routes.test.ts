import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { createOpenApiRouter } from "./openapi.routes.js";

const SPEC_PATH = fileURLToPath(new URL("../../../openapi.json", import.meta.url));

interface OpenApiDoc {
  openapi: string;
  info: { title: string; version: string };
  paths: Record<string, unknown>;
  components: { schemas: Record<string, unknown> };
}

describe("OpenAPI spec", () => {
  it("is valid JSON and documents the core surface", async () => {
    const spec = JSON.parse(await readFile(SPEC_PATH, "utf8")) as OpenApiDoc;
    expect(spec.openapi).toMatch(/^3\./);
    expect(spec.info.title).toContain("Hostel Management");
    for (const path of [
      "/health",
      "/auth/login",
      "/auth/login/mfa",
      "/users",
      "/complaints/{id}/attachments",
      "/notifications/stream",
      "/files/gallery",
      "/exports/users",
      "/metrics",
    ]) {
      expect(spec.paths, `missing path ${path}`).toHaveProperty(path);
    }
    expect(spec.components.schemas).toHaveProperty("ApiError");
    expect(spec.components.schemas).toHaveProperty("PaginationMeta");
  });

  it("is served at GET /api/v1/openapi.json without auth", async () => {
    const app = createApp({ openApiRouter: createOpenApiRouter() });
    const response = await supertest(app).get("/api/v1/openapi.json").expect(200);
    const body = response.body as OpenApiDoc;
    expect(body.info.version).toBe("1.0.0");
    expect(body.paths).toHaveProperty("/auth/login");
  });
});
