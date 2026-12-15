import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { MealFeedbackService } from "./mess-feedback.service.js";
import type { Actor } from "./mess-feedback.types.js";
import type {
  CreateMealFeedbackInput,
  FeedbackSummaryQuery,
  ListMealFeedbackQuery,
  UpdateMealFeedbackInput,
} from "./mess-feedback.validator.js";

export class MealFeedbackController {
  constructor(private readonly service: MealFeedbackService) {}

  private actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  submitFeedback = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateMealFeedbackInput;
    const record = await this.service.submitFeedback(this.actor(req), {
      studentId: body.studentId ?? this.actor(req).id,
      date: dateOnly(new Date(body.date)),
      mealType: body.mealType,
      rating: body.rating,
      comment: body.comment ?? null,
    });
    res.status(201).json(success(record));
  };

  listFeedback = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listFeedback(
      this.actor(req),
      req.query as unknown as ListMealFeedbackQuery,
    );
    res.status(200).json(result);
  };

  updateFeedback = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as UpdateMealFeedbackInput;
    const record = await this.service.updateFeedback(this.actor(req), req.params["id"] ?? "", {
      ...(body.rating !== undefined ? { rating: body.rating } : {}),
      ...(body.comment !== undefined ? { comment: body.comment } : {}),
    });
    res.status(200).json(success(record));
  };

  getSummary = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as FeedbackSummaryQuery;
    res.status(200).json(
      success(
        await this.service.getSummary({
          ...(query.from ? { from: query.from } : {}),
          ...(query.to ? { to: query.to } : {}),
        }),
      ),
    );
  };
}
