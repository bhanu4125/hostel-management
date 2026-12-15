import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { MealOptOutsController } from "./meal-opt-outs.controller.js";
import type { MealOptOutsService } from "./meal-opt-outs.service.js";
import {
  createMealOptOutSchema,
  listMealOptOutsQuerySchema,
  rebatePreviewSchema,
  rebateSummaryQuerySchema,
} from "./meal-opt-outs.validator.js";

/**
 * Meal opt-outs (`/api/v1/meal-opt-outs`). Students create/cancel their own
 * cuts and read their rebate statement; mess managers/wardens/admins read
 * all. Rebate preview is a pure calculation (no persistence).
 */
export function createMealOptOutsRouter(
  service: MealOptOutsService,
  authenticate: RequestHandler,
): Router {
  const controller = new MealOptOutsController(service);
  const router = Router();

  router.post(
    "/rebate/preview",
    authenticate,
    requirePermission("meal-opt-outs:create"),
    validate({ body: rebatePreviewSchema }),
    asyncHandler(controller.previewRebate),
  );
  router.get(
    "/rebate/summary",
    authenticate,
    requirePermission("meal-opt-outs:read"),
    validate({ query: rebateSummaryQuerySchema }),
    asyncHandler(controller.getRebateSummary),
  );
  router.post(
    "/",
    authenticate,
    requirePermission("meal-opt-outs:create"),
    validate({ body: createMealOptOutSchema }),
    asyncHandler(controller.createOptOut),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("meal-opt-outs:read"),
    validate({ query: listMealOptOutsQuerySchema }),
    asyncHandler(controller.listOptOuts),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("meal-opt-outs:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.cancelOptOut),
  );

  return router;
}
