import { Router, type RequestHandler } from "express";
import { asyncHandler } from "../../middleware/validate.js";
import { MetricsController } from "./metrics.controller.js";
import type { MetricsService } from "./metrics.service.js";

/**
 * Metrics (`/metrics` and `/api/v1/metrics`): admin-only JSON snapshot for
 * Prometheus-style polling. The recording middleware mounts in createApp.
 */
export function createMetricsRouter(service: MetricsService, authenticate: RequestHandler): Router {
  const controller = new MetricsController(service);
  const router = Router();
  router.get("/", authenticate, asyncHandler(controller.snapshot));
  return router;
}
