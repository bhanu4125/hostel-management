import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { AuthService } from "../auth/auth.service.js";
import { InMemoryFilesRepository } from "./files.repository.js";
import { createFilesRouter } from "./files.routes.js";
import { FilesService } from "./files.service.js";
import { InMemoryFileStorage } from "./files.storage.js";

const SECRET = "files-routes-secret-at-least-32ch";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

async function setup() {
  const authRepository = new InMemoryAuthRepository();
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    filesRouter: createFilesRouter(
      new FilesService(new InMemoryFilesRepository(), new InMemoryFileStorage()),
      auth,
    ),
  });
  async function register(email: string) {
    const registered = await authService.register({
      fullName: email,
      email,
      password: "Str0ng!Pass99",
    });
    return registered.tokens.accessToken;
  }
  return {
    app,
    studentToken: await register("stu@example.com"),
    otherToken: await register("other@example.com"),
  };
}

describe("files routes", () => {
  it("uploads, downloads and deletes a file over HTTP with owner isolation", async () => {
    const { app, studentToken, otherToken } = await setup();

    // Unauthenticated upload is rejected.
    await supertest(app)
      .post("/api/v1/files")
      .attach("file", PNG, { filename: "pic.png", contentType: "image/png" })
      .expect(401);

    const uploaded = await supertest(app)
      .post("/api/v1/files")
      .set("Authorization", `Bearer ${studentToken}`)
      .attach("file", PNG, { filename: "pic.png", contentType: "image/png" })
      .field("entityType", "Complaint")
      .field("entityId", "c-1")
      .expect(201);
    const file = (uploaded.body as { data: { id: string; filename: string; entityType: string } })
      .data;
    expect(file.filename).toBe("pic.png");
    expect(file.entityType).toBe("Complaint");

    // Owner downloads the exact bytes; another student gets 404.
    const download = await supertest(app)
      .get(`/api/v1/files/${file.id}/content`)
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(200);
    expect(Buffer.from(download.body as Buffer).equals(PNG)).toBe(true);
    expect(download.headers["content-type"]).toContain("image/png");

    await supertest(app)
      .get(`/api/v1/files/${file.id}`)
      .set("Authorization", `Bearer ${otherToken}`)
      .expect(404);

    // Entity listing + mine listing reflect the upload.
    const byEntity = await supertest(app)
      .get("/api/v1/files/by-entity?entityType=Complaint&entityId=c-1")
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(200);
    expect((byEntity.body as { data: unknown[] }).data).toHaveLength(1);

    const mine = await supertest(app)
      .get("/api/v1/files/mine?page=1&limit=20")
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(200);
    expect((mine.body as { meta: { total: number } }).meta.total).toBe(1);

    // Delete by owner, then reads 404.
    await supertest(app)
      .delete(`/api/v1/files/${file.id}`)
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(200);
    await supertest(app)
      .get(`/api/v1/files/${file.id}`)
      .set("Authorization", `Bearer ${studentToken}`)
      .expect(404);
  });

  it("rejects uploads with an unsupported content type (415)", async () => {
    const { app, studentToken } = await setup();
    await supertest(app)
      .post("/api/v1/files")
      .set("Authorization", `Bearer ${studentToken}`)
      .attach("file", Buffer.from("MZ"), {
        filename: "app.exe",
        contentType: "application/x-msdownload",
      })
      .expect(415);
  });
});
