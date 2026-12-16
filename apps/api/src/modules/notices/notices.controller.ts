import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { NoticesService } from "./notices.service.js";
import type { Actor } from "./notices.types.js";
import type {
  CreateNoticeInput,
  NoticesFeedQuery,
  UpdateNoticeInput,
} from "./notices.validator.js";

export class NoticesController {
  constructor(private readonly service: NoticesService) {}

  private actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  createNotice = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateNoticeInput;
    const notice = await this.service.createNotice(this.actor(req), {
      title: body.title,
      body: body.body,
      audience: body.audience,
      blockId: body.blockId ?? null,
      floorId: body.floorId ?? null,
      isPinned: body.isPinned,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
    });
    res.status(201).json(success(notice));
  };

  getFeed = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as NoticesFeedQuery;
    res
      .status(200)
      .json(success(await this.service.getFeed(this.actor(req), query.includeExpired ?? false)));
  };

  updateNotice = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as UpdateNoticeInput;
    const notice = await this.service.updateNotice(this.actor(req), req.params["id"] ?? "", {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.body !== undefined ? { body: body.body } : {}),
      ...(body.audience !== undefined ? { audience: body.audience } : {}),
      ...(body.blockId !== undefined ? { blockId: body.blockId } : {}),
      ...(body.floorId !== undefined ? { floorId: body.floorId } : {}),
      ...(body.isPinned !== undefined ? { isPinned: body.isPinned } : {}),
      ...(body.expiresAt !== undefined
        ? { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null }
        : {}),
    });
    res.status(200).json(success(notice));
  };

  deleteNotice = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.deleteNotice(this.actor(req), req.params["id"] ?? "")));
  };
}
