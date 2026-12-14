import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { getHealthStatus } from "./health.service.js";

export function healthController(_req: Request, res: Response): void {
  res.status(200).json(success(getHealthStatus()));
}
