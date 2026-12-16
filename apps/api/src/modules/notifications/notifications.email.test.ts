import { describe, expect, it, vi } from "vitest";
import {
  EmailService,
  InMemoryEmailOutboxRepository,
  type Mailer,
  type OutgoingEmail,
} from "./notifications.email.js";
import { InMemoryNotificationsRepository } from "./notifications.repository.js";
import { NotificationsService } from "./notifications.service.js";

describe("EmailService outbox", () => {
  it("drains pending mail through the mailer and marks rows sent", async () => {
    const sent: OutgoingEmail[] = [];
    const mailer: Mailer = {
      send: async (email) => {
        sent.push(email);
      },
    };
    const service = new EmailService(new InMemoryEmailOutboxRepository(), mailer);
    await service.queue({ to: "a@example.com", subject: "Hi", body: "Body" });
    await service.queue({ to: "b@example.com", subject: "Yo", body: "Again" });

    const result = await service.processPending();
    expect(result).toEqual({ sent: 2, failed: 0 });
    expect(sent.map((m) => m.to)).toEqual(["a@example.com", "b@example.com"]);

    // Second drain finds nothing pending.
    expect(await service.processPending()).toEqual({ sent: 0, failed: 0 });
  });

  it("records failures with attempts and keeps draining the batch", async () => {
    const repository = new InMemoryEmailOutboxRepository();
    const mailer: Mailer = {
      send: async (email) => {
        if (email.to === "bad@example.com") throw new Error("SMTP down");
      },
    };
    const service = new EmailService(repository, mailer);
    await service.queue({ to: "bad@example.com", subject: "Fail me", body: "x" });
    await service.queue({ to: "good@example.com", subject: "Fine", body: "y" });

    const result = await service.processPending();
    expect(result).toEqual({ sent: 1, failed: 1 });

    const rows = [...(repository as unknown as { rows: Map<string, unknown> }).rows.values()] as {
      status: string;
      attempts: number;
      lastError: string | null;
    }[];
    const failedRow = rows.find((r) => r.status === "FAILED");
    expect(failedRow?.attempts).toBe(1);
    expect(failedRow?.lastError).toBe("SMTP down");
  });

  it("queues an email when a notification is created for a known user", async () => {
    const outbox = new InMemoryEmailOutboxRepository();
    const delivered: OutgoingEmail[] = [];
    const emailService = new EmailService(outbox, {
      send: async (email) => {
        delivered.push(email);
      },
    });
    const notifications = new NotificationsService(new InMemoryNotificationsRepository(), {
      users: {
        findUserById: async (id: string) =>
          id === "user-1" ? { email: "asha@example.com" } : null,
      },
      email: emailService,
    });

    await notifications.notify({ userId: "user-1", title: "Resolved", body: "Fan fixed" });
    await notifications.notify({ userId: "ghost", title: "Nobody", body: "No user row" });

    const result = await emailService.processPending();
    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(delivered[0]).toMatchObject({ to: "asha@example.com", subject: "Resolved" });
    expect(vi).toBeDefined();
  });
});
