import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import { dateOnly } from "./meal-opt-outs.policy.js";
import type { MealOptOutsService } from "./meal-opt-outs.service.js";
import type { Actor } from "./meal-opt-outs.types.js";
import type {
  CreateMealOptOutInput,
  ListMealOptOutsQuery,
  RebatePreviewInput,
  RebateSummaryQuery,
} from "./meal-opt-outs.validator.js";

export class MealOptOutsController {
  constructor(private readonly service: MealOptOutsService) {}

  private actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  createOptOut = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateMealOptOutInput;
    const record = await this.service.createOptOut(this.actor(req), {
      studentId: body.studentId ?? this.actor(req).id,
      date: dateOnly(new Date(body.date)),
      mealType: body.mealType,
      reason: body.reason ?? null,
    });
    res.status(201).json(success(record));
  };

  listOptOuts = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listOptOuts(
      this.actor(req),
      req.query as unknown as ListMealOptOutsQuery,
    );
    res.status(200).json(result);
  };

  cancelOptOut = async (req: Request, res: Response): Promise<void> => {
    const record = await this.service.cancelOptOut(this.actor(req), req.params["id"] ?? "");
    res.status(200).json(success(record));
  };

  getRebateSummary = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as RebateSummaryQuery;
    res
      .status(200)
      .json(
        success(await this.service.getRebateSummary(this.actor(req), query.studentId, query.month)),
      );
  };

  previewRebate = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as RebatePreviewInput;
    res
      .status(200)
      .json(success(this.service.previewRebate(dateOnly(new Date(body.date)), body.mealTypes)));
  };
}
