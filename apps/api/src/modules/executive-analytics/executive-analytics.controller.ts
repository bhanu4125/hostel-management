import type { Request, Response } from "express";
import { success } from "@hms/shared";
import type { ExecutiveAnalyticsService } from "./executive-analytics.service.js";
import type { ExecutiveOverviewQuery } from "./executive-analytics.validator.js";

export class ExecutiveAnalyticsController {
  constructor(private readonly service: ExecutiveAnalyticsService) {}

  getOverview = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ExecutiveOverviewQuery;
    const overview = await this.service.getOverview(query.days ?? 30, {
      refresh: query.refresh ?? false,
    });
    res.status(200).json(success(overview));
  };
}
