import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { forbidden, unauthorized } from "../../common/errors.js";
import type { MetricsService } from "./metrics.service.js";

export class MetricsController {
  constructor(private readonly service: MetricsService) {}

  snapshot = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    if (req.user.role !== "ADMIN") {
      throw forbidden("Metrics are restricted to administrators");
    }
    res.status(200).json(success(this.service.snapshot()));
  };
}
