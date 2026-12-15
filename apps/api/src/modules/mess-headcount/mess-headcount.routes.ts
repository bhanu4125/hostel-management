import { Router, type RequestHandler } from "express";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { MessHeadcountController } from "./mess-headcount.controller.js";
import type { MessHeadcountService } from "./mess-headcount.service.js";
import { headcountQuerySchema } from "./mess-headcount.validator.js";

/**
 * Headcount forecast (`GET /api/v1/mess-headcount?date=YYYY-MM-DD`).
 * Operational data for the kitchen: mess managers and wardens only.
 */
export function createMessHeadcountRouter(
  service: MessHeadcountService,
  authenticate: RequestHandler,
): Router {
  const controller = new MessHeadcountController(service);
  const router = Router();

  router.get(
    "/",
    authenticate,
    requirePermission("mess-headcount:read"),
    validate({ query: headcountQuerySchema }),
    asyncHandler(controller.getForecast),
  );

  return router;
}
