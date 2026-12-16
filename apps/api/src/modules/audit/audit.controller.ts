import type { Request, Response } from "express";
import { success } from "@hms/shared";
import type { AuditService } from "./audit.service.js";
import type { ListAuditQuery } from "./audit.validator.js";

export class AuditController {
  constructor(private readonly service: AuditService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.list(req.query as unknown as ListAuditQuery);
    res.status(200).json(result);
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getById(req.params["id"] ?? "")));
  };
}
