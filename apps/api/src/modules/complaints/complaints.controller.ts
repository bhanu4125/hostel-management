import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized, validationError } from "../../common/errors.js";
import type { ComplaintsService } from "./complaints.service.js";
import type { Actor } from "./complaints.types.js";
import type {
  AssignComplaintInput,
  CreateComplaintInput,
  ListComplaintsQuery,
  ResolveComplaintInput,
  UpdateComplaintInput,
} from "./complaints.validator.js";

export class ComplaintsController {
  constructor(private readonly service: ComplaintsService) {}

  protected actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  createComplaint = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateComplaintInput;
    const complaint = await this.service.createComplaint(this.actor(req), {
      studentId: body.studentId ?? this.actor(req).id,
      roomId: body.roomId ?? null,
      blockId: body.blockId ?? null,
      category: body.category,
      title: body.title,
      description: body.description,
      priority: body.priority,
    });
    res.status(201).json(success(complaint));
  };

  listComplaints = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listComplaints(
      this.actor(req),
      req.query as unknown as ListComplaintsQuery,
    );
    res.status(200).json(result);
  };

  getComplaint = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getComplaint(this.actor(req), req.params["id"] ?? "")));
  };

  updateComplaint = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as UpdateComplaintInput;
    res.status(200).json(
      success(
        await this.service.updateComplaint(this.actor(req), req.params["id"] ?? "", {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.priority !== undefined ? { priority: body.priority } : {}),
          ...(body.category !== undefined ? { category: body.category } : {}),
          ...(body.roomId !== undefined ? { roomId: body.roomId } : {}),
          ...(body.blockId !== undefined ? { blockId: body.blockId } : {}),
        }),
      ),
    );
  };

  getBreaches = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getBreaches(this.actor(req))));
  };

  assignComplaint = async (req: Request, res: Response): Promise<void> => {
    const { assignedToId } = req.body as AssignComplaintInput;
    res
      .status(200)
      .json(
        success(
          await this.service.assignComplaint(this.actor(req), req.params["id"] ?? "", assignedToId),
        ),
      );
  };

  startWork = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.startWork(this.actor(req), req.params["id"] ?? "")));
  };

  resolveComplaint = async (req: Request, res: Response): Promise<void> => {
    const { resolutionNotes } = req.body as ResolveComplaintInput;
    res
      .status(200)
      .json(
        success(
          await this.service.resolveComplaint(
            this.actor(req),
            req.params["id"] ?? "",
            resolutionNotes,
          ),
        ),
      );
  };

  reopenComplaint = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.reopenComplaint(this.actor(req), req.params["id"] ?? "")));
  };

  closeComplaint = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.closeComplaint(this.actor(req), req.params["id"] ?? "")));
  };

  addAttachment = async (req: Request, res: Response): Promise<void> => {
    const file = (
      req as Request & {
        file?: { originalname: string; mimetype: string; buffer: Buffer };
      }
    ).file;
    if (!file) throw validationError('A file upload named "file" is required');
    const stored = await this.service.addAttachment(this.actor(req), req.params["id"] ?? "", {
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });
    res.status(201).json(success(stored));
  };

  listAttachments = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.listAttachments(this.actor(req), req.params["id"] ?? "")));
  };

  removeAttachment = async (req: Request, res: Response): Promise<void> => {
    await this.service.removeAttachment(
      this.actor(req),
      req.params["id"] ?? "",
      req.params["fileId"] ?? "",
    );
    res.status(200).json(success({ deleted: true }));
  };

  restoreComplaint = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.restoreComplaint(this.actor(req), req.params["id"] ?? "")));
  };

  listTrashed = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as { page: number; limit: number };
    res
      .status(200)
      .json(await this.service.listDeletedComplaints(this.actor(req), query.page, query.limit));
  };

  deleteComplaint = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.deleteComplaint(this.actor(req), req.params["id"] ?? "")));
  };
}
