import { describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryFilesRepository } from "../files/files.repository.js";
import { FilesService } from "../files/files.service.js";
import { InMemoryFileStorage } from "../files/files.storage.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryComplaintsRepository } from "./complaints.repository.js";
import { createComplaintsRouter } from "./complaints.routes.js";
import { ComplaintsService } from "./complaints.service.js";

const SECRET = "complaint-attachments-secret-32ch";
const PASSWORD = "Str0ng!Pass99";
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x10]);

async function setup() {
  const users = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(users);
  const usersRepository = new InMemoryUsersRepository(users);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const filesService = new FilesService(new InMemoryFilesRepository(), new InMemoryFileStorage());
  const complaintsService = new ComplaintsService(
    new InMemoryComplaintsRepository(),
    usersRepository,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    filesService,
  );
  const auth = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, auth),
    complaintsRouter: createComplaintsRouter(complaintsService, auth),
  });

  async function makeUser(email: string, role: "STUDENT" | "WARDEN" | "CARETAKER") {
    const user = await usersRepository.createUser({
      fullName: email,
      email,
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role,
    });
    const login = await authService.login({ email, password: PASSWORD });
    if (!("tokens" in login)) throw new Error(`expected token session for ${email}`);
    return { user, token: login.tokens.accessToken };
  }

  const student = await makeUser("stu@example.com", "STUDENT");
  const other = await makeUser("other@example.com", "STUDENT");
  const warden = await makeUser("warden@example.com", "WARDEN");
  const tech = await makeUser("tech@example.com", "CARETAKER");

  async function fileComplaint(): Promise<string> {
    const response = await supertest(app)
      .post("/api/v1/complaints")
      .set("Authorization", `Bearer ${student.token}`)
      .send({
        studentId: student.user.id,
        category: "PLUMBING",
        title: "Leaking tap",
        description: "Kitchen tap leaks all night",
        priority: "MEDIUM",
      })
      .expect(201);
    return (response.body as { data: { id: string } }).data.id;
  }

  return { app, student, other, warden, tech, fileComplaint };
}

function uploadTo(app: ReturnType<typeof createApp>, complaintId: string, token: string) {
  return supertest(app)
    .post(`/api/v1/complaints/${complaintId}/attachments`)
    .set("Authorization", `Bearer ${token}`)
    .attach("file", JPG, { filename: "leak.jpg", contentType: "image/jpeg" });
}

describe("complaint attachments", () => {
  it("owner uploads while OPEN, staff can view, strangers cannot, warden moderates", async () => {
    const ctx = await setup();
    const complaintId = await ctx.fileComplaint();

    const uploaded = await uploadTo(ctx.app, complaintId, ctx.student.token).expect(201);
    const file = (uploaded.body as { data: { id: string; entityType: string; entityId: string } })
      .data;
    expect(file.entityType).toBe("Complaint");
    expect(file.entityId).toBe(complaintId);

    // Unsupported types still rejected by the files layer.
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/attachments`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .attach("file", Buffer.from("MZ"), {
        filename: "x.exe",
        contentType: "application/x-msdownload",
      })
      .expect(415);

    // Warden (staff) sees it; another student is forbidden.
    const wardenList = await supertest(ctx.app)
      .get(`/api/v1/complaints/${complaintId}/attachments`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(200);
    expect((wardenList.body as { data: unknown[] }).data).toHaveLength(1);
    await supertest(ctx.app)
      .get(`/api/v1/complaints/${complaintId}/attachments`)
      .set("Authorization", `Bearer ${ctx.other.token}`)
      .expect(403);
    await uploadTo(ctx.app, complaintId, ctx.other.token).expect(403);

    // After assignment the student can no longer attach, but the technician can.
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/assign`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .send({ assignedToId: ctx.tech.user.id })
      .expect(200);
    await uploadTo(ctx.app, complaintId, ctx.student.token).expect(409);
    const techUpload = await uploadTo(ctx.app, complaintId, ctx.tech.token).expect(201);
    const techFile = (techUpload.body as { data: { id: string } }).data;

    // The student cannot delete the technician's photo (invisible to them →
    // 404 at the files layer); the warden can.
    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${complaintId}/attachments/${techFile.id}`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(404);
    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${complaintId}/attachments/${techFile.id}`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .expect(200);

    // The owner deletes their own; the list is then empty.
    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${complaintId}/attachments/${file.id}`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    const finalList = await supertest(ctx.app)
      .get(`/api/v1/complaints/${complaintId}/attachments`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(200);
    expect((finalList.body as { data: unknown[] }).data).toHaveLength(0);

    // Deleting a nonexistent attachment 404s.
    await supertest(ctx.app)
      .delete(`/api/v1/complaints/${complaintId}/attachments/550e8400-e29b-41d4-a716-446655440000`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .expect(404);
  });

  it("rejects attachments on closed complaints", async () => {
    const ctx = await setup();
    const complaintId = await ctx.fileComplaint();

    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/assign`)
      .set("Authorization", `Bearer ${ctx.warden.token}`)
      .send({ assignedToId: ctx.tech.user.id })
      .expect(200);
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/start`)
      .set("Authorization", `Bearer ${ctx.tech.token}`)
      .send({})
      .expect(200);
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/resolve`)
      .set("Authorization", `Bearer ${ctx.tech.token}`)
      .send({ resolutionNotes: "Replaced the washer" })
      .expect(200);
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/close`)
      .set("Authorization", `Bearer ${ctx.student.token}`)
      .send({})
      .expect(200);

    await uploadTo(ctx.app, complaintId, ctx.tech.token).expect(409);
    await uploadTo(ctx.app, complaintId, ctx.warden.token).expect(409);
  });
});
