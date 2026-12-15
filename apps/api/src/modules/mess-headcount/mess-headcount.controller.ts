import type { Request, Response } from "express";
import { success } from "@hms/shared";
import type { MessHeadcountService } from "./mess-headcount.service.js";
import type { HeadcountQuery } from "./mess-headcount.validator.js";

export class MessHeadcountController {
  constructor(private readonly service: MessHeadcountService) {}

  getForecast = async (req: Request, res: Response): Promise<void> => {
    const { date } = req.query as unknown as HeadcountQuery;
    res.status(200).json(success(await this.service.getForecast(date)));
  };
}
