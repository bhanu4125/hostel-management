import { Router, type RequestHandler } from "express";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { ExecutiveAnalyticsController } from "./executive-analytics.controller.js";
import type { ExecutiveAnalyticsService } from "./executive-analytics.service.js";
import { executiveOverviewQuerySchema } from "./executive-analytics.validator.js";

/**
 * Executive analytics (`GET /api/v1/executive-analytics/overview`).
 * Admin/warden only (`analytics:read`); responses are Redis-cached for
 * 120s per window size (`?refresh=true` busts the cache).
 */
export function createExecutiveAnalyticsRouter(
  service: ExecutiveAnalyticsService,
  authenticate: RequestHandler,
): Router {
  const controller = new ExecutiveAnalyticsController(service);
  const router = Router();

  router.get(
    "/overview",
    authenticate,
    requirePermission("analytics:read"),
    validate({ query: executiveOverviewQuerySchema }),
    asyncHandler(controller.getOverview),
  );

  return router;
}
