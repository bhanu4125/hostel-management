import type { Request, Response } from "express";
import { success, type PaginationQuery } from "@hms/shared";
import { unauthorized, validationError } from "../../common/errors.js";
import { sanitizeFilename } from "./files.service.js";
import type { FilesService } from "./files.service.js";
import type { Actor } from "./files.types.js";
import type { ListByEntityQuery, UploadFileBody } from "./files.validator.js";

interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

export class FilesController {
  constructor(private readonly service: FilesService) {}

  private actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  upload = async (req: Request, res: Response): Promise<void> => {
    const file = (req as Request & { file?: UploadedFile }).file;
    if (!file) throw validationError('A file upload named "file" is required');
    const body = (req.body ?? {}) as UploadFileBody;
    const stored = await this.service.upload(this.actor(req), {
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
      entityType: body.entityType ?? null,
      entityId: body.entityId ?? null,
    });
    res.status(201).json(success(stored));
  };

  listMine = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as PaginationQuery;
    res.status(200).json(await this.service.listMine(this.actor(req), query.page, query.limit));
  };

  listGallery = async (req: Request, res: Response): Promise<void> => {
    this.actor(req);
    const query = req.query as unknown as PaginationQuery;
    res.status(200).json(await this.service.listGallery(this.actor(req), query.page, query.limit));
  };

  listByEntity = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ListByEntityQuery;
    res
      .status(200)
      .json(
        success(await this.service.listByEntity(this.actor(req), query.entityType, query.entityId)),
      );
  };

  getFile = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getForActor(this.actor(req), req.params["id"] ?? "")));
  };

  download = async (req: Request, res: Response): Promise<void> => {
    const { file, buffer } = await this.service.download(this.actor(req), req.params["id"] ?? "");
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${sanitizeFilename(file.filename).replace(/"/g, "")}"`,
    );
    res.status(200).send(buffer);
  };

  uploadAvatar = async (req: Request, res: Response): Promise<void> => {
    const file = (req as Request & { file?: UploadedFile }).file;
    if (!file) throw validationError('A file upload named "file" is required');
    const stored = await this.service.setAvatar(this.actor(req), {
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });
    res.status(201).json(success(stored));
  };

  downloadAvatar = async (req: Request, res: Response): Promise<void> => {
    this.actor(req); // authentication required, ownership is not
    const { file, buffer } = await this.service.downloadAvatar(req.params["userId"] ?? "");
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Cache-Control", "private, max-age=300");
    res.status(200).send(buffer);
  };

  removeAvatar = async (req: Request, res: Response): Promise<void> => {
    await this.service.removeAvatar(this.actor(req));
    res.status(200).json(success({ deleted: true }));
  };

  deleteFile = async (req: Request, res: Response): Promise<void> => {
    await this.service.delete(this.actor(req), req.params["id"] ?? "");
    res.status(200).json(success({ deleted: true }));
  };
}
