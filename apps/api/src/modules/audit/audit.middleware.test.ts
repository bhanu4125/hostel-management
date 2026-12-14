import express, { type NextFunction, type Request, type Response } from "express";
import supertest from "supertest";
import { describe, expect, it } from "vitest";
import type { Role } from "@hms/shared";
import { errorHandler } from "../../middleware/error-handler.js";
import { auditLogger } from "./audit.middleware.js";
import { InMemoryAuditRepository } from "./audit.repository.js";
import { createAuditRouter } from "./audit.routes.js";
import { AuditService } from "./audit.service.js";

/** Stub auth: identity and role arrive via headers for guard assertions. */
function stubAuth(req: Request, _res: Response, next: NextFunction): void {
  const role = (req.header("x-test-role") as Role | undefined) ?? "STUDENT";
  req.user = {
    id: req.header("x-test-user-id") ?? "actor-1",
    email: "actor@example.com",
    fullName: "Actor",
    role,
  };
  next();
}

function buildApp() {
  const repository = new InMemoryAuditRepository();
  const service = new AuditService(repository);
  const app = express();
  app.use(express.json());
  app.use(auditLogger(service));

  app.post("/api/v1/widgets", stubAuth, (req, res) => {
    res.locals["auditEntity"] = "Widget";
    res.locals["auditEntityId"] = "widget-42";
    res.locals["auditBefore"] = { name: "Old name", password: "before-secret" };
    res.status(201).json({ id: "widget-42", name: req.body["name"] });
  });
  app.get("/api/v1/widgets", (_req, res) => {
    res.status(200).json({ items: [] });
  });
  app.post("/api/v1/widgets/fail", (_req, res) => {
    res.status(422).json({ success: false });
  });
  app.post("/api/v1/auth/login", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.use("/api/v1/audit-logs", createAuditRouter(service, stubAuth));
  app.use(errorHandler);
  return { app, repository };
}

async function flushAudit(): Promise<void> {
  // Recording happens on the response `finish` event (fire-and-forget).
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe("auditLogger middleware", () => {
  it("records successful mutations with actor, action, entity and redacted diff", async () => {
    const { app, repository } = buildApp();
    await supertest(app)
      .post("/api/v1/widgets")
      .set("x-test-user-id", "admin-9")
      .send({ name: "New name", password: "after-secret" })
      .expect(201);
    await flushAudit();

    const { entries, total } = await repository.list({ page: 1, limit: 20 });
    expect(total).toBe(1);
    expect(entries[0]).toMatchObject({
      actorId: "admin-9",
      action: "CREATE",
      entity: "Widget",
      entityId: "widget-42",
    });
    const metadata = entries[0]?.metadata as {
      diff: { changedKeys: string[]; after: Record<string, unknown> };
    };
    expect(metadata.diff.after["name"]).toBe("New name");
    expect(metadata.diff.after["password"]).toBe("[REDACTED]");
    expect(metadata.diff.changedKeys).toContain("name");
  });

  it("skips reads and failed mutations, and maps login to the LOGIN action", async () => {
    const { app, repository } = buildApp();
    await supertest(app).get("/api/v1/widgets").expect(200);
    await supertest(app).post("/api/v1/widgets/fail").send({}).expect(422);
    await supertest(app).post("/api/v1/auth/login").send({}).expect(200);
    await flushAudit();

    const { entries, total } = await repository.list({ page: 1, limit: 20 });
    expect(total).toBe(1);
    expect(entries[0]?.action).toBe("LOGIN");
  });
});

describe("audit-logs routes", () => {
  it("serves the trail to audit-logs:read holders and forbids others", async () => {
    const { app, repository } = buildApp();
    await repository.create({
      actorId: "admin-1",
      action: "CREATE",
      entity: "Users",
      entityId: "user-1",
    });

    const denied = await supertest(app)
      .get("/api/v1/audit-logs")
      .set("x-test-role", "STUDENT")
      .expect(403);
    expect(denied.body.error.code).toBe("FORBIDDEN");

    const allowed = await supertest(app)
      .get("/api/v1/audit-logs")
      .set("x-test-role", "ADMIN")
      .expect(200);
    expect(allowed.body.success).toBe(true);
    expect(allowed.body.data).toHaveLength(1);
    expect(allowed.body.data[0].entity).toBe("Users");
  });
});
