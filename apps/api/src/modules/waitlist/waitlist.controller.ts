import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { WaitlistService } from "./waitlist.service.js";
import type {
  JoinWaitlistInput,
  ListWaitlistQuery,
  PromoteBedInput,
} from "./waitlist.validator.js";

export class WaitlistController {
  constructor(private readonly service: WaitlistService) {}

  private actor(req: Request): { id: string; role: string } {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  joinWaitlist = async (req: Request, res: Response): Promise<void> => {
    const entry = await this.service.joinWaitlist(this.actor(req), req.body as JoinWaitlistInput);
    res.status(201).json(success(entry));
  };

  listWaitlist = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listWaitlist(req.query as unknown as ListWaitlistQuery);
    res.status(200).json(result);
  };

  getEntry = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getEntry(req.params["id"] ?? "")));
  };

  cancelEntry = async (req: Request, res: Response): Promise<void> => {
    const entry = await this.service.cancelEntry(this.actor(req), req.params["id"] ?? "");
    res.status(200).json(success(entry));
  };

  promoteBed = async (req: Request, res: Response): Promise<void> => {
    const { bedId } = req.body as PromoteBedInput;
    const result = await this.service.promoteForVacatedBed(bedId, this.actor(req).id);
    res.status(200).json(success(result));
  };
}
