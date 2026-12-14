import express, { type NextFunction, type Request, type Response } from "express";
import supertest from "supertest";
import { describe, expect, it } from "vitest";
import type { Role } from "@hms/shared";
import { errorHandler } from "./error-handler.js";
import { requirePermission, requireRole } from "./rbac.js";

/**
 * Test double for `authenticate`: trusts an `x-test-role` header so guard
 * behaviour can be exercised without issuing real tokens per role.
 */
function fakeAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const role = req.header("x-test-role") as Role | undefined;
  if (role) {
    req.user = { id: "u1", email: "u@example.com", fullName: "Test User", role };
  }
  next();
}

function buildApp() {
  const app = express();
  app.get("/admin-only", fakeAuthenticate, requireRole("ADMIN"), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.delete("/users", fakeAuthenticate, requirePermission("users:delete"), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe("requireRole", () => {
  it("allows listed roles and forbids everyone else", async () => {
    const request = supertest(buildApp());
    await request.get("/admin-only").set("x-test-role", "ADMIN").expect(200);
    const denied = await request.get("/admin-only").set("x-test-role", "STUDENT").expect(403);
    expect(denied.body.error.code).toBe("FORBIDDEN");
  });

  it("fails closed with 401 when unauthenticated", async () => {
    const request = supertest(buildApp());
    const response = await request.get("/admin-only").expect(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });
});

describe("requirePermission", () => {
  it("enforces the shared permission matrix", async () => {
    const request = supertest(buildApp());
    await request.delete("/users").set("x-test-role", "ADMIN").expect(200);
    await request.delete("/users").set("x-test-role", "WARDEN").expect(403);
    await request.delete("/users").expect(401);
  });
});
