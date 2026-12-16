import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { VisitorsService } from "./visitors.service.js";
import type { Actor } from "./visitors.types.js";
import type {
  CheckInVisitorInput,
  CreateVisitorInput,
  HostSearchQuery,
  ListVisitorsQuery,
} from "./visitors.validator.js";

export class VisitorsController {
  constructor(private readonly service: VisitorsService) {}

  private actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  createVisitor = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateVisitorInput;
    const visitor = await this.service.createVisitor(this.actor(req), {
      hostId: body.hostId ?? this.actor(req).id,
      visitorName: body.visitorName,
      phone: body.phone ?? null,
      purpose: body.purpose ?? null,
      expectedAt: body.expectedAt ? new Date(body.expectedAt) : null,
      idProofType: body.idProofType ?? null,
      idProofNumber: body.idProofNumber ?? null,
    });
    res.status(201).json(success(visitor));
  };

  listVisitors = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listVisitors(
      this.actor(req),
      req.query as unknown as ListVisitorsQuery,
    );
    res.status(200).json(result);
  };

  getVisitor = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getVisitor(this.actor(req), req.params["id"] ?? "")));
  };

  checkIn = async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as CheckInVisitorInput;
    res.status(200).json(
      success(
        await this.service.checkIn(this.actor(req), req.params["id"] ?? "", {
          ...(body.idProofType !== undefined ? { idProofType: body.idProofType } : {}),
          ...(body.idProofNumber !== undefined ? { idProofNumber: body.idProofNumber } : {}),
        }),
      ),
    );
  };

  checkOut = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.checkOut(this.actor(req), req.params["id"] ?? "")));
  };

  cancelVisitor = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.cancelVisitor(this.actor(req), req.params["id"] ?? "")));
  };

  deleteVisitor = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.deleteVisitor(this.actor(req), req.params["id"] ?? "")));
  };

  searchHosts = async (req: Request, res: Response): Promise<void> => {
    const { q } = req.query as unknown as HostSearchQuery;
    res.status(200).json(success(await this.service.searchHosts(q)));
  };
}
