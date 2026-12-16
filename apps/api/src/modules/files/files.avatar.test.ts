import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryFilesRepository } from "./files.repository.js";
import { createFilesRouter } from "./files.routes.js";
import { FilesService } from "./files.service.js";
import { InMemoryFileStorage } from "./files.storage.js";

const SECRET = "files-avatar-secret-at-least-32ch";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

describe("avatars", () => {
  it("links, replaces (deleting the old file) and removes avatars; peers may view", async () => {
    const users = new Map<string, UserRecord>();
    const authRepository = new InMemoryAuthRepository(users);
    const usersRepository = new InMemoryUsersRepository(users);
    const authService = new AuthService(authRepository, {
      jwtSecret: SECRET,
      accessExpiresIn: "15m",
      refreshExpiresInDays: 30,
    });
    const storage = new InMemoryFileStorage();
    const filesRepository = new InMemoryFilesRepository();
    const filesService = new FilesService(filesRepository, storage, {}, usersRepository);
    const auth = authenticate(SECRET, authRepository);
    const app = createApp({
      authRouter: createAuthRouter(authService, auth),
      filesRouter: createFilesRouter(filesService, auth),
    });

    async function register(email: string) {
      const registered = await authService.register({
        fullName: email,
        email,
        password: "Str0ng!Pass99",
      });
      return { user: registered.user, token: registered.tokens.accessToken };
    }
    const stu = await register("stu@example.com");
    const peer = await register("peer@example.com");

    // No avatar yet → 404.
    await supertest(app)
      .get(`/api/v1/files/avatar/${stu.user.id}/content`)
      .set("Authorization", `Bearer ${peer.token}`)
      .expect(404);

    // PDFs are not avatars.
    await supertest(app)
      .post("/api/v1/files/avatar")
      .set("Authorization", `Bearer ${stu.token}`)
      .attach("file", PNG, { filename: "doc.pdf", contentType: "application/pdf" })
      .expect(415);

    // Upload a PNG avatar; the user record now points at it.
    const first = await supertest(app)
      .post("/api/v1/files/avatar")
      .set("Authorization", `Bearer ${stu.token}`)
      .attach("file", PNG, { filename: "me.png", contentType: "image/png" })
      .expect(201);
    const firstFile = (first.body as { data: { id: string } }).data;
    expect(await usersRepository.getAvatarFileId(stu.user.id)).toBe(firstFile.id);

    // A peer student can fetch it (directory-style visibility).
    const peerView = await supertest(app)
      .get(`/api/v1/files/avatar/${stu.user.id}/content`)
      .set("Authorization", `Bearer ${peer.token}`)
      .expect(200);
    expect(Buffer.from(peerView.body as Buffer).equals(PNG)).toBe(true);

    // Replacing the avatar deletes the previous file's bytes and metadata.
    const second = await supertest(app)
      .post("/api/v1/files/avatar")
      .set("Authorization", `Bearer ${stu.token}`)
      .attach("file", JPG, { filename: "me.jpg", contentType: "image/jpeg" })
      .expect(201);
    const secondFile = (second.body as { data: { id: string; storageKey: string } }).data;
    expect(await usersRepository.getAvatarFileId(stu.user.id)).toBe(secondFile.id);
    expect(await filesRepository.findById(firstFile.id)).toBeNull();

    // Removal unlinks and deletes; subsequent fetches 404.
    await supertest(app)
      .delete("/api/v1/files/avatar")
      .set("Authorization", `Bearer ${stu.token}`)
      .expect(200);
    expect(await usersRepository.getAvatarFileId(stu.user.id)).toBeNull();
    expect(await filesRepository.findById(secondFile.id)).toBeNull();
    await supertest(app)
      .get(`/api/v1/files/avatar/${stu.user.id}/content`)
      .set("Authorization", `Bearer ${peer.token}`)
      .expect(404);
  });
});
