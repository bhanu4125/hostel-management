import type { Request, Response } from "express";
import { success } from "@hms/shared";
import type { OccupancyService } from "./occupancy.service.js";
import type { OccupancyQuery } from "./occupancy.validator.js";

export class OccupancyController {
  constructor(private readonly service: OccupancyService) {}

  getSummary = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as OccupancyQuery;
    res
      .status(200)
      .json(success(await this.service.getSummary({ refresh: query.refresh ?? false })));
  };

  getHeatmap = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as OccupancyQuery;
    res
      .status(200)
      .json(success(await this.service.getHeatmap({ refresh: query.refresh ?? false })));
  };
}
