import { Router, type RequestHandler } from "express";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { OccupancyController } from "./occupancy.controller.js";
import type { OccupancyService } from "./occupancy.service.js";
import { occupancyQuerySchema } from "./occupancy.validator.js";

/**
 * Occupancy reads (`/api/v1/occupancy/summary`, `/heatmap`). Both need
 * `occupancy:read`; responses are Redis-cached for 60s (`?refresh=true`
 * bypasses the cache).
 */
export function createOccupancyRouter(
  service: OccupancyService,
  authenticate: RequestHandler,
): Router {
  const controller = new OccupancyController(service);
  const router = Router();

  router.get(
    "/summary",
    authenticate,
    requirePermission("occupancy:read"),
    validate({ query: occupancyQuerySchema }),
    asyncHandler(controller.getSummary),
  );
  router.get(
    "/heatmap",
    authenticate,
    requirePermission("occupancy:read"),
    validate({ query: occupancyQuerySchema }),
    asyncHandler(controller.getHeatmap),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("occupancy:read"),
    validate({ query: occupancyQuerySchema }),
    asyncHandler(controller.getSummary),
  );

  return router;
}
