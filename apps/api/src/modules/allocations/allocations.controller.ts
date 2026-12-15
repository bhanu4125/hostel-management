import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { AllocationsService } from "./allocations.service.js";
import type {
  AssignBedInput,
  ListAllocationsQuery,
  TransferBedInput,
  VacateBedInput,
} from "./allocations.validator.js";

export class AllocationsController {
  constructor(private readonly service: AllocationsService) {}

  private actorId(req: Request): string {
    if (!req.user) throw unauthorized();
    return req.user.id;
  }

  assignBed = async (req: Request, res: Response): Promise<void> => {
    const record = await this.service.assignBed(this.actorId(req), req.body as AssignBedInput);
    res.status(201).json(success(record));
  };

  listAllocations = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listAllocations(req.query as unknown as ListAllocationsQuery);
    res.status(200).json(result);
  };

  getAllocation = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getAllocation(req.params["id"] ?? "")));
  };

  vacateBed = async (req: Request, res: Response): Promise<void> => {
    const record = await this.service.vacateBed(
      this.actorId(req),
      req.params["id"] ?? "",
      (req.body ?? {}) as VacateBedInput,
    );
    res.status(200).json(success(record));
  };

  transferBed = async (req: Request, res: Response): Promise<void> => {
    const record = await this.service.transferBed(
      this.actorId(req),
      req.params["id"] ?? "",
      req.body as TransferBedInput,
    );
    res.status(200).json(success(record));
  };

  cancelAllocation = async (req: Request, res: Response): Promise<void> => {
    const record = await this.service.cancelAllocation(
      this.actorId(req),
      req.params["id"] ?? "",
      (req.body ?? {}) as VacateBedInput,
    );
    res.status(200).json(success(record));
  };
}
