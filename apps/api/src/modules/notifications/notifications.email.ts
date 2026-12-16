import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

export type EmailStatus = "PENDING" | "SENT" | "FAILED";

export interface EmailOutboxRecord {
  id: string;
  to: string;
  subject: string;
  body: string;
  status: EmailStatus;
  attempts: number;
  lastError: string | null;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  body: string;
}

/** Mail transport port; production plugs SMTP here, dev/test use fakes. */
export interface Mailer {
  send(email: OutgoingEmail): Promise<void>;
}

/** Development mailer: logs instead of delivering (never silently drops). */
export class ConsoleMailer implements Mailer {
  async send(email: OutgoingEmail): Promise<void> {
    process.stdout.write(
      `[email:outbox] to=${email.to} subject=${JSON.stringify(email.subject)}\n`,
    );
  }
}

export interface EmailOutboxRepository {
  create(input: OutgoingEmail): Promise<EmailOutboxRecord>;
  listPending(limit: number): Promise<EmailOutboxRecord[]>;
  markSent(id: string): Promise<void>;
  markFailed(id: string, error: string, attempts: number): Promise<void>;
}

export class InMemoryEmailOutboxRepository implements EmailOutboxRepository {
  constructor(private readonly rows: Map<string, EmailOutboxRecord> = new Map()) {}

  async create(input: OutgoingEmail): Promise<EmailOutboxRecord> {
    const now = new Date();
    const record: EmailOutboxRecord = {
      id: randomUUID(),
      ...input,
      status: "PENDING",
      attempts: 0,
      lastError: null,
      sentAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(record.id, record);
    return { ...record };
  }

  async listPending(limit: number): Promise<EmailOutboxRecord[]> {
    return [...this.rows.values()]
      .filter((r) => r.status === "PENDING")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limit)
      .map((r) => ({ ...r }));
  }

  async markSent(id: string): Promise<void> {
    const record = this.rows.get(id);
    if (record) {
      record.status = "SENT";
      record.sentAt = new Date();
      record.attempts += 1;
      record.updatedAt = new Date();
    }
  }

  async markFailed(id: string, error: string, attempts: number): Promise<void> {
    const record = this.rows.get(id);
    if (record) {
      record.status = "FAILED";
      record.lastError = error;
      record.attempts = attempts;
      record.updatedAt = new Date();
    }
  }
}

export class PrismaEmailOutboxRepository implements EmailOutboxRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: OutgoingEmail): Promise<EmailOutboxRecord> {
    const row = await this.prisma.emailOutbox.create({ data: input });
    return { ...row, status: row.status as EmailStatus };
  }

  async listPending(limit: number): Promise<EmailOutboxRecord[]> {
    const rows = await this.prisma.emailOutbox.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    return rows.map((r) => ({ ...r, status: r.status as EmailStatus }));
  }

  async markSent(id: string): Promise<void> {
    await this.prisma.emailOutbox.update({
      where: { id },
      data: { status: "SENT", sentAt: new Date(), attempts: { increment: 1 } },
    });
  }

  async markFailed(id: string, error: string, attempts: number): Promise<void> {
    await this.prisma.emailOutbox.update({
      where: { id },
      data: { status: "FAILED", lastError: error, attempts },
    });
  }
}

/**
 * Outbox worker: drains PENDING rows oldest-first through the mailer.
 * Failures are recorded per-row (attempts + lastError) and never abort
 * the batch. A cron/endpoint calls `processPending` periodically.
 */
export class EmailService {
  constructor(
    private readonly repository: EmailOutboxRepository,
    private readonly mailer: Mailer = new ConsoleMailer(),
  ) {}

  async queue(email: OutgoingEmail): Promise<EmailOutboxRecord> {
    return this.repository.create(email);
  }

  async processPending(limit = 50): Promise<{ sent: number; failed: number }> {
    const pending = await this.repository.listPending(limit);
    let sent = 0;
    let failed = 0;
    for (const row of pending) {
      try {
        await this.mailer.send({ to: row.to, subject: row.subject, body: row.body });
        await this.repository.markSent(row.id);
        sent += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.repository.markFailed(row.id, message, row.attempts + 1);
        failed += 1;
      }
    }
    return { sent, failed };
  }
}
