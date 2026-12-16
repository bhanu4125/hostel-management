import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { AppError, unauthorized } from "../../common/errors.js";
import { verifyAccessToken } from "../auth/auth.security.js";
import type { NotificationsService } from "./notifications.service.js";
import type { ListNotificationsQuery } from "./notifications.validator.js";

import type { EmailService } from "./notifications.email.js";

export class NotificationsController {
  constructor(
    private readonly service: NotificationsService,
    private readonly jwtSecret?: string,
    private readonly emailService?: EmailService,
  ) {}

  private userId(req: Request): string {
    if (!req.user) throw unauthorized();
    return req.user.id;
  }

  listMine = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ListNotificationsQuery;
    const result = await this.service.listMine(this.userId(req), {
      page: query.page,
      limit: query.limit,
      unreadOnly: query.unreadOnly ?? false,
    });
    res.status(200).json(result);
  };

  unreadCount = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.unreadCount(this.userId(req))));
  };

  markRead = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.markRead(this.userId(req), req.params["id"] ?? "")));
  };

  /**
   * SSE live stream. EventSource cannot send Authorization headers, so the
   * access token may also arrive as `?accessToken=` (still verified).
   */
  stream = async (req: Request, res: Response): Promise<void> => {
    if (!this.jwtSecret) {
      throw new AppError(500, "STREAM_NOT_CONFIGURED", "Notification streaming is not configured");
    }
    const headerToken = req.header("authorization")?.replace(/^Bearer\s+/i, "");
    const queryToken =
      typeof req.query["accessToken"] === "string" ? req.query["accessToken"] : undefined;
    const token = headerToken ?? queryToken;
    let userId: string;
    try {
      if (!token) throw new Error("missing token");
      userId = verifyAccessToken(token, this.jwtSecret).sub;
    } catch {
      throw unauthorized("Invalid access token");
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const { unread } = await this.service.unreadCount(userId);
    res.write(`event: ready\ndata: ${JSON.stringify({ unread })}\n\n`);

    const unsubscribe = this.service.subscribe(userId, (notification) => {
      res.write(`event: notification\ndata: ${JSON.stringify(notification)}\n\n`);
    });
    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 25_000);
    heartbeat.unref?.();

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  };

  processEmails = async (_req: Request, res: Response): Promise<void> => {
    if (!this.emailService) {
      throw new AppError(500, "EMAIL_NOT_CONFIGURED", "Email outbox processing is not configured");
    }
    res.status(200).json(success(await this.emailService.processPending(50)));
  };

  markAllRead = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.markAllRead(this.userId(req))));
  };
}
