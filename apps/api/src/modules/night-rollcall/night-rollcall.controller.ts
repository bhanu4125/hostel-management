import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { NightRollcallService } from "./night-rollcall.service.js";
import type { Actor } from "./night-rollcall.types.js";
import type {
  RecordBatchInput,
  RollcallListQuery,
  RollcallSummaryQuery,
} from "./night-rollcall.validator.js";

export class NightRollcallController {
  constructor(private readonly service: NightRollcallService) {}

  private actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  recordBatch = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as RecordBatchInput;
    const saved = await this.service.recordBatch(this.actor(req), {
      date: dateOnly(new Date(body.date)),
      floorId: body.floorId,
      entries: body.entries,
    });
    res.status(201).json(success(saved));
  };

  listRecords = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as RollcallListQuery;
    res.status(200).json(success(await this.service.listRecords(query.date, query.floorId)));
  };

  getSummary = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as RollcallSummaryQuery;
    res.status(200).json(success(await this.service.getSummary(query.date, query.floorId)));
  };
}
