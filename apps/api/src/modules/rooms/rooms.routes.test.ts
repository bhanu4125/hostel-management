import supertest from "supertest";
import { describe, expect, it } from "vitest";
import type { RequestHandler } from "express";
import { createApp } from "../../app.js";
import { InMemoryBlocksRepository } from "../blocks/blocks.repository.js";
import { BlocksService } from "../blocks/blocks.service.js";
import { InMemoryRoomsRepository } from "./rooms.repository.js";
import { createBedsRouter, createRoomsRouter } from "./rooms.routes.js";
import { RoomsService } from "./rooms.service.js";
import type { Express } from "express";

const asAdmin: RequestHandler = (req, _res, next) => {
  req.user = {
    id: "550e8400-e29b-41d4-a716-446655440001",
    email: "admin@example.com",
    fullName: "Root Admin",
    role: "ADMIN",
  };
  next();
};

async function buildApp(): Promise<{ request: ReturnType<typeof supertest>; floorId: string }> {
  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const block = await blocksService.createBlock({ name: "Rosewood" });
  const floor = await blocksService.createFloor(block.id, { floorNumber: 1 });
  const app: Express = createApp({
    roomsRouter: createRoomsRouter(roomsService, asAdmin),
    bedsRouter: createBedsRouter(roomsService, asAdmin),
  });
  return { request: supertest(app), floorId: floor.id };
}

describe("rooms & beds routes", () => {
  it("creates rooms and beds, enforces capacity, and toggles maintenance", async () => {
    const { request, floorId } = await buildApp();

    const room = await request
      .post("/api/v1/rooms")
      .send({ floorId, roomNumber: "101", category: "DOUBLE", acType: "AC" })
      .expect(201);
    const roomId = room.body.data.id as string;
    expect(room.body.data.capacity).toBe(2);

    const bed1 = await request
      .post(`/api/v1/rooms/${roomId}/beds`)
      .send({ bedNumber: "B1", assetTag: "BED-101-1" })
      .expect(201);
    const bedId = bed1.body.data.id as string;
    await request.post(`/api/v1/rooms/${roomId}/beds`).send({ bedNumber: "B2" }).expect(201);
    await request.post(`/api/v1/rooms/${roomId}/beds`).send({ bedNumber: "B3" }).expect(409);

    const beds = await request.get(`/api/v1/rooms/${roomId}/beds`).expect(200);
    expect(beds.body.data).toHaveLength(2);

    const locked = await request
      .post(`/api/v1/beds/${bedId}/maintenance`)
      .send({ locked: true, reason: "Broken frame" })
      .expect(200);
    expect(locked.body.data.status).toBe("MAINTENANCE");

    const unlocked = await request
      .post(`/api/v1/beds/${bedId}/maintenance`)
      .send({ locked: false })
      .expect(200);
    expect(unlocked.body.data.status).toBe("VACANT");

    const reserved = await request
      .patch(`/api/v1/beds/${bedId}/status`)
      .send({ status: "RESERVED" })
      .expect(200);
    expect(reserved.body.data.status).toBe("RESERVED");
  });

  it("updates rooms and deactivates beds/rooms", async () => {
    const { request, floorId } = await buildApp();
    const room = await request
      .post("/api/v1/rooms")
      .send({ floorId, roomNumber: "102", category: "SINGLE", acType: "NON_AC" })
      .expect(201);
    const roomId = room.body.data.id as string;

    const updated = await request
      .patch(`/api/v1/rooms/${roomId}`)
      .send({ category: "DOUBLE", acType: "AC" })
      .expect(200);
    expect(updated.body.data).toMatchObject({ category: "DOUBLE", acType: "AC", capacity: 2 });

    const bed = await request
      .post(`/api/v1/rooms/${roomId}/beds`)
      .send({ bedNumber: "B1" })
      .expect(201);
    const deactivatedBed = await request.delete(`/api/v1/beds/${bed.body.data.id}`).expect(200);
    expect(deactivatedBed.body.data.isActive).toBe(false);

    const deactivatedRoom = await request.delete(`/api/v1/rooms/${roomId}`).expect(200);
    expect(deactivatedRoom.body.data.isActive).toBe(false);
  });

  it("validates payloads", async () => {
    const { request } = await buildApp();
    await request.post("/api/v1/rooms").send({ roomNumber: "x" }).expect(422);
    await request.get("/api/v1/rooms/550e8400-e29b-41d4-a716-446655440000").expect(404);
  });
});
