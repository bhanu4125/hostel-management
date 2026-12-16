import type { Server } from "node:http";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { authenticate } from "../auth/auth.middleware.js";
import { InMemoryAuthRepository } from "../auth/auth.repository.js";
import { createAuthRouter } from "../auth/auth.routes.js";
import { AuthService } from "../auth/auth.service.js";
import { InMemoryNotificationsRepository } from "./notifications.repository.js";
import { createNotificationsRouter } from "./notifications.routes.js";
import { NotificationsService } from "./notifications.service.js";

const SECRET = "notifications-stream-secret-32chars";

async function setup() {
  const authRepository = new InMemoryAuthRepository();
  const authService = new AuthService(authRepository, {
    jwtSecret: SECRET,
    accessExpiresIn: "15m",
    refreshExpiresInDays: 30,
  });
  const notifications = new NotificationsService(new InMemoryNotificationsRepository());
  const app = createApp({
    authRouter: createAuthRouter(authService, authenticate(SECRET, authRepository)),
    notificationsRouter: createNotificationsRouter(
      notifications,
      authenticate(SECRET, authRepository),
      {
        jwtSecret: SECRET,
      },
    ),
  });
  const registered = await authService.register({
    fullName: "Stu Dent",
    email: "stu@example.com",
    password: "Str0ng!Pass99",
  });
  return {
    app,
    notifications,
    userId: registered.user.id,
    accessToken: registered.tokens.accessToken,
  };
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

describe("notification SSE stream", () => {
  let server: Server | undefined;
  afterAll(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server?.close(() => resolve()));
    }
  });

  it("streams ready + live notifications to the owner only", async () => {
    const ctx = await setup();
    const started = await listen(ctx.app);
    server = started.server;

    const other = await ctx.notifications.notify({
      userId: "someone-else",
      title: "Not yours",
      body: "hidden",
    });
    expect(other.userId).toBe("someone-else");

    const response = await fetch(
      `${started.base}/api/v1/notifications/stream?accessToken=${ctx.accessToken}`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body!.getReader();

    const ready = await readUntil(reader, (t) => t.includes("event: ready"));
    expect(ready).toContain('"unread":0');

    await ctx.notifications.notify({
      userId: ctx.userId,
      title: "Live hello",
      body: "You got a notification",
    });
    const live = await readUntil(reader, (t) => t.includes("Live hello"));
    expect(live).toContain("event: notification");

    await reader.cancel();
  });

  it("rejects missing or invalid tokens", async () => {
    const ctx = await setup();
    const started = await listen(ctx.app);
    server = started.server;
    const noToken = await fetch(`${started.base}/api/v1/notifications/stream`);
    expect(noToken.status).toBe(401);
    const badToken = await fetch(
      `${started.base}/api/v1/notifications/stream?accessToken=bad.token.here`,
    );
    expect(badToken.status).toBe(401);
  });
});
