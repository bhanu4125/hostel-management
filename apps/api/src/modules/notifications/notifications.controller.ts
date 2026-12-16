import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { NotificationsService } from "./notifications.service.js";
import type { ListNotificationsQuery } from "./notifications.validator.js";

export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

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

  markAllRead = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.markAllRead(this.userId(req))));
  };
}
