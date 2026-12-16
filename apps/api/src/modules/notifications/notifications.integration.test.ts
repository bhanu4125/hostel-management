import type { Server } from "node:http";
import { afterAll, describe, expect, it } from "vitest";
import supertest from "supertest";
import { createApp, type AppDependencies } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { hashPassword } from "../auth/auth.security.js";
import { AuthService } from "../auth/auth.service.js";
import type { UserRecord } from "../auth/auth.types.js";
import { InMemoryComplaintsRepository } from "../complaints/complaints.repository.js";
import { createComplaintsRouter } from "../complaints/complaints.routes.js";
import { ComplaintsService } from "../complaints/complaints.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import {
  EmailService,
  InMemoryEmailOutboxRepository,
  type OutgoingEmail,
} from "./notifications.email.js";
import { InMemoryNotificationsRepository } from "./notifications.repository.js";
import { createNotificationsRouter } from "./notifications.routes.js";
import { NotificationsService } from "./notifications.service.js";

/**
 * End-to-end: a complaint filed over HTTP drives notifications through
 * every channel — persisted inbox, SSE live stream and the email outbox —
 * with per-user isolation enforced at each step. One shared in-memory user
 * map backs auth, users and complaints, mirroring production wiring.
 */
const SECRET = "notifications-integration-secret-32c";
const PASSWORD = "Str0ng!Pass99";

async function setup() {
  const users = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(users);
  const usersRepository = new InMemoryUsersRepository(users);
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });

  const delivered: OutgoingEmail[] = [];
  const emailService = new EmailService(new InMemoryEmailOutboxRepository(), {
    send: async (email) => {
      delivered.push(email);
    },
  });
  const notifications = new NotificationsService(new InMemoryNotificationsRepository(), {
    users: usersRepository,
    email: emailService,
  });
  const complaints = new ComplaintsService(
    new InMemoryComplaintsRepository(),
    usersRepository,
    undefined,
    undefined,
    undefined,
    undefined,
    (input) => notifications.notify(input),
  );

  const authenticateMw = authenticate(SECRET, authRepository);
  const app = createApp({
    authRouter: createAuthRouter(authService, authenticateMw),
    complaintsRouter: createComplaintsRouter(complaints, authenticateMw),
    notificationsRouter: createNotificationsRouter(notifications, authenticateMw, {
      jwtSecret: SECRET,
      emailService,
    }),
  } satisfies AppDependencies);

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
    return { user, accessToken: login.tokens.accessToken };
  }

  const student = await makeUser("stu@example.com", "STUDENT");
  const warden = await makeUser("warden@example.com", "WARDEN");
  const tech = await makeUser("tech@example.com", "CARETAKER");

  async function fileComplaint(): Promise<string> {
    const response = await supertest(app)
      .post("/api/v1/complaints")
      .set("Authorization", `Bearer ${student.accessToken}`)
      .send({
        studentId: student.user.id,
        category: "ELECTRICAL",
        title: "Fan broken",
        description: "Ceiling fan stopped working",
        priority: "HIGH",
      })
      .expect(201);
    return (response.body as { data: { id: string } }).data.id;
  }

  return { app, notifications, emailService, delivered, student, warden, tech, fileComplaint };
}

function listen(app: ReturnType<typeof createApp>): Promise<{ server: Server; base: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

async function readUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (text: string) => boolean,
  timeoutMs = 3000,
): Promise<string> {
  const decoder = new TextDecoder();
  let buffer = "";
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    if (predicate(buffer)) return buffer;
  }
  throw new Error(`Timed out waiting for stream data; received: ${buffer}`);
}

interface NotificationBody {
  id: string;
  title: string;
  isRead: boolean;
  entityId: string | null;
}

describe("notifications end-to-end", () => {
  let servers: Server[] = [];
  afterAll(async () => {
    for (const server of servers) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    servers = [];
  });

  it("assigning a complaint notifies the student over inbox, SSE and email — and nobody else", async () => {
    const ctx = await setup();
    const { server, base } = await listen(ctx.app);
    servers.push(server);

    const complaintId = await ctx.fileComplaint();

    // Student opens the live stream before the assignment happens.
    const streamResponse = await fetch(
      `${base}/api/v1/notifications/stream?accessToken=${ctx.student.accessToken}`,
    );
    expect(streamResponse.status).toBe(200);
    const reader = streamResponse.body!.getReader();
    const ready = await readUntil(reader, (t) => t.includes("event: ready"));
    expect(ready).toContain('"unread":0');

    // Warden assigns the technician over HTTP.
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/assign`)
      .set("Authorization", `Bearer ${ctx.warden.accessToken}`)
      .send({ assignedToId: ctx.tech.user.id })
      .expect(200);

    // The student sees it live on SSE.
    const live = await readUntil(reader, (t) => t.includes("Complaint assigned"));
    expect(live).toContain("event: notification");
    await reader.cancel();

    // Persisted inbox + unread count for the student...
    const inbox = await supertest(ctx.app)
      .get("/api/v1/notifications?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .expect(200);
    const inboxBody = inbox.body as { data: NotificationBody[]; meta: { total: number } };
    expect(inboxBody.meta.total).toBe(1);
    expect(inboxBody.data[0]?.title).toBe("Complaint assigned");
    expect(inboxBody.data[0]?.entityId).toBe(complaintId);

    const unread = await supertest(ctx.app)
      .get("/api/v1/notifications/unread-count")
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .expect(200);
    expect((unread.body as { data: { unread: number } }).data.unread).toBe(1);

    // ...but the technician's inbox stays empty (isolation).
    const techInbox = await supertest(ctx.app)
      .get("/api/v1/notifications?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.tech.accessToken}`)
      .expect(200);
    expect((techInbox.body as { meta: { total: number } }).meta.total).toBe(0);

    // Marking read requires ownership: the tech cannot mark the student's item.
    const notificationId = inboxBody.data[0]!.id;
    await supertest(ctx.app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set("Authorization", `Bearer ${ctx.tech.accessToken}`)
      .send({})
      .expect(404);
    await supertest(ctx.app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .send({})
      .expect(200);

    // The outbox captured one email for the student; draining delivers it.
    const processed = await supertest(ctx.app)
      .post("/api/v1/notifications/emails/process")
      .set("Authorization", `Bearer ${ctx.warden.accessToken}`)
      .send({})
      .expect(200);
    expect((processed.body as { data: { sent: number; failed: number } }).data).toEqual({
      sent: 1,
      failed: 0,
    });
    expect(ctx.delivered).toHaveLength(1);
    expect(ctx.delivered[0]).toMatchObject({
      to: "stu@example.com",
      subject: "Complaint assigned",
    });
  });

  it("works through start/resolve, filters unread, and marks all read", async () => {
    const ctx = await setup();
    const complaintId = await ctx.fileComplaint();

    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/assign`)
      .set("Authorization", `Bearer ${ctx.warden.accessToken}`)
      .send({ assignedToId: ctx.tech.user.id })
      .expect(200);
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/start`)
      .set("Authorization", `Bearer ${ctx.tech.accessToken}`)
      .send({})
      .expect(200);
    await supertest(ctx.app)
      .post(`/api/v1/complaints/${complaintId}/resolve`)
      .set("Authorization", `Bearer ${ctx.tech.accessToken}`)
      .send({ resolutionNotes: "Replaced the regulator" })
      .expect(200);

    // Three transitions → three notifications, newest (resolved) first.
    const inbox = await supertest(ctx.app)
      .get("/api/v1/notifications?page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .expect(200);
    const inboxBody = inbox.body as { data: NotificationBody[]; meta: { total: number } };
    expect(inboxBody.meta.total).toBe(3);
    expect(inboxBody.data.map((n) => n.title)).toEqual([
      "Complaint resolved",
      "Work started",
      "Complaint assigned",
    ]);

    const unreadOnly = await supertest(ctx.app)
      .get("/api/v1/notifications?unreadOnly=true&page=1&limit=20")
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .expect(200);
    expect((unreadOnly.body as { meta: { total: number } }).meta.total).toBe(3);

    const marked = await supertest(ctx.app)
      .post("/api/v1/notifications/read-all")
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .send({})
      .expect(200);
    expect((marked.body as { data: { markedRead: number } }).data.markedRead).toBe(3);

    const unreadAfter = await supertest(ctx.app)
      .get("/api/v1/notifications/unread-count")
      .set("Authorization", `Bearer ${ctx.student.accessToken}`)
      .expect(200);
    expect((unreadAfter.body as { data: { unread: number } }).data.unread).toBe(0);

    // Every transition also queued mail to the student.
    const drained = await ctx.emailService.processPending();
    expect(drained).toEqual({ sent: 3, failed: 0 });
    expect(ctx.delivered.map((m) => m.to)).toEqual([
      "stu@example.com",
      "stu@example.com",
      "stu@example.com",
    ]);
  });
});
