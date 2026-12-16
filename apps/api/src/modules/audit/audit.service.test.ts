import { describe, expect, it } from "vitest";
import { InMemoryAuditRepository } from "./audit.repository.js";
import { AuditService, computeDiff, sanitizeForAudit } from "./audit.service.js";

describe("sanitizeForAudit", () => {
  it("redacts credential-like keys at any depth", () => {
    const sanitized = sanitizeForAudit({
      email: "a@example.com",
      password: "hunter2",
      nested: { accessToken: "abc", keep: 1 },
      list: [{ refresh_token: "xyz" }, { plain: true }],
      Authorization: "Bearer secret",
    }) as Record<string, unknown>;
    expect(sanitized["password"]).toBe("[REDACTED]");
    expect(sanitized["Authorization"]).toBe("[REDACTED]");
    expect(sanitized["email"]).toBe("a@example.com");
    const nested = sanitized["nested"] as Record<string, unknown>;
    expect(nested["accessToken"]).toBe("[REDACTED]");
    expect(nested["keep"]).toBe(1);
    const list = sanitized["list"] as Record<string, unknown>[];
    expect(list[0]?.["refresh_token"]).toBe("[REDACTED]");
    expect(list[1]?.["plain"]).toBe(true);
  });

  it("truncates very long strings and leaves scalars untouched", () => {
    const long = sanitizeForAudit("x".repeat(600)) as string;
    expect(long.length).toBeLessThan(600);
    expect(sanitizeForAudit(42)).toBe(42);
    expect(sanitizeForAudit(null)).toBeNull();
  });
});

describe("computeDiff", () => {
  it("reports changed, added and removed keys on sanitized snapshots", () => {
    const diff = computeDiff(
      { fullName: "Asha", phone: "111", password: "old-secret" },
      { fullName: "Asha Rao", email: "a@example.com", password: "new-secret" },
    );
    // Password is redacted on both sides, so it does not register as a change.
    expect(diff.changedKeys.sort()).toEqual(["email", "fullName", "phone"]);
    expect(diff.before["password"]).toBe("[REDACTED]");
    expect(diff.after["password"]).toBe("[REDACTED]");
    expect(diff.after["fullName"]).toBe("Asha Rao");
  });

  it("reports no changes for identical payloads", () => {
    expect(computeDiff({ a: 1 }, { a: 1 }).changedKeys).toEqual([]);
    expect(computeDiff(undefined, undefined).changedKeys).toEqual([]);
  });
});

describe("AuditService", () => {
  it("records sanitized entries and lists them newest-first with filters", async () => {
    const service = new AuditService(new InMemoryAuditRepository());
    await service.record({
      actorId: "admin-1",
      action: "CREATE",
      entity: "Users",
      entityId: "user-1",
      metadata: { password: "hunter2", diff: { changedKeys: ["email"] } },
    });
    await service.record({
      actorId: "admin-2",
      action: "LOGIN",
      entity: "Auth",
      metadata: { path: "/api/v1/auth/login" },
    });

    const all = await service.list({ page: 1, limit: 20, sortOrder: "asc" });
    expect(all.meta?.total).toBe(2);
    expect(all.data[0]?.action).toBe("LOGIN");
    const metadata = all.data[1]?.metadata as Record<string, unknown>;
    expect(metadata["password"]).toBe("[REDACTED]");

    const byActor = await service.list({
      page: 1,
      limit: 20,
      actorId: "admin-1",
      sortOrder: "asc",
    });
    expect(byActor.meta?.total).toBe(1);
    expect(byActor.data[0]?.entity).toBe("Users");
  });

  it("returns copies so stored entries cannot be mutated by callers", async () => {
    const service = new AuditService(new InMemoryAuditRepository());
    const record = await service.record({
      actorId: null,
      action: "UPDATE",
      entity: "Rooms",
      metadata: { nested: { value: 1 } },
    });
    (record.metadata as { nested: { value: number } }).nested.value = 999;
    const listed = await service.list({ page: 1, limit: 20, sortOrder: "asc" });
    expect((listed.data[0]?.metadata as { nested: { value: number } }).nested.value).toBe(1);
  });

  it("filters by entityId and date range, and fetches single entries", async () => {
    const service = new AuditService(new InMemoryAuditRepository());
    const first = await service.record({
      actorId: "admin-1",
      action: "CREATE",
      entity: "Complaint",
      entityId: "c-1",
      metadata: {},
    });
    await service.record({
      actorId: "admin-1",
      action: "UPDATE",
      entity: "Complaint",
      entityId: "c-2",
      metadata: {},
    });

    const byEntityId = await service.list({
      page: 1,
      limit: 20,
      entityId: "c-1",
      sortOrder: "asc",
    });
    expect(byEntityId.data.map((e) => e.entityId)).toEqual(["c-1"]);

    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    const inRange = await service.list({
      page: 1,
      limit: 20,
      from: yesterday,
      to: tomorrow,
      sortOrder: "asc",
    });
    expect(inRange.meta?.total).toBe(2);
    const futureOnly = await service.list({
      page: 1,
      limit: 20,
      from: tomorrow,
      sortOrder: "asc",
    });
    expect(futureOnly.meta?.total).toBe(0);
    const pastOnly = await service.list({
      page: 1,
      limit: 20,
      to: yesterday,
      sortOrder: "asc",
    });
    expect(pastOnly.meta?.total).toBe(0);

    const fetched = await service.getById(first.id);
    expect(fetched.entityId).toBe("c-1");
    await expect(service.getById("550e8400-e29b-41d4-a716-446655440000")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
