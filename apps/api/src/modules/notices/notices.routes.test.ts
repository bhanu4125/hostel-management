import supertest from "supertest";
import { describe, expect, it } from "vitest";
import type { RequestHandler } from "express";
import { createApp } from "../../app.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryNoticesRepository } from "./notices.repository.js";
import { createNoticesRouter } from "./notices.routes.js";
import { NoticesService } from "./notices.service.js";

const asWarden: RequestHandler = (req, _res, next) => {
  req.user = {
    id: "550e8400-e29b-41d4-a716-446655440001",
    email: "warden@example.com",
    fullName: "Wanda Warden",
    role: "WARDEN",
  };
  next();
};

async function buildApp() {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const service = new NoticesService(new InMemoryNoticesRepository(), blocksRepository);
  const app = createApp({ noticesRouter: createNoticesRouter(service, asWarden) });
  return { request: supertest(app), blockId: block.id, floorId: floor.id };
}

describe("notices routes", () => {
  it("publishes, pins, lists and deletes notices", async () => {
    const { request, floorId } = await buildApp();
    const created = await request
      .post("/api/v1/notices")
      .send({
        title: "Floor drill",
        body: "Fire drill at 7pm tonight",
        audience: "FLOOR",
        floorId,
        isPinned: false,
      })
      .expect(201);
    const id = created.body.data.id as string;

    const pinned = await request
      .patch(`/api/v1/notices/${id}`)
      .send({ isPinned: true })
      .expect(200);
    expect(pinned.body.data.isPinned).toBe(true);

    const feed = await request.get("/api/v1/notices").expect(200);
    expect(feed.body.data).toHaveLength(1);
    expect(feed.body.data[0].title).toBe("Floor drill");

    await request.delete(`/api/v1/notices/${id}`).expect(200);
    const after = await request.get("/api/v1/notices").expect(200);
    expect(after.body.data).toHaveLength(0);
  });

  it("validates audience targets", async () => {
    const { request } = await buildApp();
    await request
      .post("/api/v1/notices")
      .send({ title: "Missing block", body: "Body text here", audience: "BLOCK" })
      .expect(422);
  });
});
