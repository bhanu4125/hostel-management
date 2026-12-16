import supertest from "supertest";
import { describe, expect, it } from "vitest";
import type { RequestHandler } from "express";
import { createApp } from "../../app.js";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryVisitorsRepository } from "./visitors.repository.js";
import { createVisitorsRouter } from "./visitors.routes.js";
import { VisitorsService } from "./visitors.service.js";

const PASSWORD = "Str0ng!Pass99";

async function buildApp() {
  const usersRepository = new InMemoryUsersRepository();
  const host = await usersRepository.createUser({
    fullName: "Stu Dent",
    email: "stu@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "STUDENT",
  });
  const caretaker = await usersRepository.createUser({
    fullName: "Sam Security",
    email: "security@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "CARETAKER",
  });
  const asSecurity: RequestHandler = (req, _res, next) => {
    req.user = {
      id: caretaker.id,
      email: caretaker.email,
      fullName: caretaker.fullName,
      role: "CARETAKER",
    };
    next();
  };
  const service = new VisitorsService(
    new InMemoryVisitorsRepository(),
    usersRepository,
    usersRepository,
  );
  const app = createApp({ visitorsRouter: createVisitorsRouter(service, asSecurity) });
  return { request: supertest(app), host };
}

describe("visitors routes", () => {
  it("searches hosts and walks check-in → check-out over HTTP", async () => {
    const { request, host } = await buildApp();

    const found = await request.get("/api/v1/visitors/host-search?q=stu").expect(200);
    expect(found.body.data.map((h: { id: string }) => h.id)).toContain(host.id);

    const created = await request
      .post("/api/v1/visitors")
      .send({ hostId: host.id, visitorName: "Dad", purpose: "Visit" })
      .expect(201);
    const id = created.body.data.id as string;

    await request.post(`/api/v1/visitors/${id}/check-in`).send({}).expect(422);
    const checkedIn = await request
      .post(`/api/v1/visitors/${id}/check-in`)
      .send({ idProofType: "PASSPORT", idProofNumber: "Z1234567" })
      .expect(200);
    expect(checkedIn.body.data.status).toBe("CHECKED_IN");

    const checkedOut = await request.post(`/api/v1/visitors/${id}/check-out`).send({}).expect(200);
    expect(checkedOut.body.data.status).toBe("CHECKED_OUT");

    const listed = await request.get("/api/v1/visitors?status=CHECKED_OUT").expect(200);
    expect(listed.body.data).toHaveLength(1);
  });

  it("validates create payloads", async () => {
    const { request, host } = await buildApp();
    await request.post("/api/v1/visitors").send({ hostId: host.id, visitorName: "X" }).expect(422);
  });
});
