import supertest from "supertest";
import { describe, expect, it } from "vitest";
import type { RequestHandler } from "express";
import { createApp } from "../../app.js";
import { InMemoryMessMenusRepository } from "./mess-menus.repository.js";
import { createMessMenusRouter } from "./mess-menus.routes.js";
import { MessMenusService } from "./mess-menus.service.js";

const asAdmin: RequestHandler = (req, _res, next) => {
  req.user = {
    id: "550e8400-e29b-41d4-a716-446655440001",
    email: "admin@example.com",
    fullName: "Root Admin",
    role: "ADMIN",
  };
  next();
};

function buildApp() {
  const service = new MessMenusService(new InMemoryMessMenusRepository());
  return supertest(createApp({ messMenusRouter: createMessMenusRouter(service, asAdmin) }));
}

describe("mess-menus routes", () => {
  it("creates, updates, deactivates entries and resolves day/week views", async () => {
    const request = buildApp();
    const created = await request
      .post("/api/v1/mess-menus")
      .send({ dayOfWeek: 0, mealType: "BREAKFAST", items: "Sunday special" })
      .expect(201);
    const id = created.body.data.id as string;

    const listed = await request.get("/api/v1/mess-menus?mealType=BREAKFAST").expect(200);
    expect(listed.body.data).toHaveLength(1);

    const updated = await request
      .patch(`/api/v1/mess-menus/${id}`)
      .send({ items: "Sunday brunch" })
      .expect(200);
    expect(updated.body.data.items).toBe("Sunday brunch");

    const day = await request.get("/api/v1/mess-menus/day?date=2026-12-20").expect(200);
    expect(day.body.data.meals[0].items).toBe("Sunday brunch");

    const week = await request.get("/api/v1/mess-menus/weekly?weekStart=2026-12-14").expect(200);
    expect(week.body.data).toHaveLength(7);
    expect(week.body.data[6].date).toBe("2026-12-20");

    const deactivated = await request.delete(`/api/v1/mess-menus/${id}`).expect(200);
    expect(deactivated.body.data.isActive).toBe(false);
    const dayAfter = await request.get("/api/v1/mess-menus/day?date=2026-12-20").expect(200);
    expect(dayAfter.body.data.meals[0].items).toBeNull();
  });

  it("validates payloads and unknown ids", async () => {
    const request = buildApp();
    await request.post("/api/v1/mess-menus").send({ mealType: "LUNCH" }).expect(422);
    await request.get("/api/v1/mess-menus/550e8400-e29b-41d4-a716-446655440000").expect(404);
    await request.get("/api/v1/mess-menus/day").expect(422);
  });
});
