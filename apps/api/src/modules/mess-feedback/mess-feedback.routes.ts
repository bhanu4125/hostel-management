import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { MealFeedbackController } from "./mess-feedback.controller.js";
import type { MealFeedbackService } from "./mess-feedback.service.js";
import {
  createMealFeedbackSchema,
  feedbackSummaryQuerySchema,
  listMealFeedbackQuerySchema,
  updateMealFeedbackSchema,
} from "./mess-feedback.validator.js";

/**
 * Meal feedback (`/api/v1/mess-feedback`). Students submit/edit their own
 * ratings; managers/wardens/admins read lists and the aggregated summary.
 */
export function createMealFeedbackRouter(
  service: MealFeedbackService,
  authenticate: RequestHandler,
): Router {
  const controller = new MealFeedbackController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("mess-feedback:create"),
    validate({ body: createMealFeedbackSchema }),
    asyncHandler(controller.submitFeedback),
  );
  router.get(
    "/summary",
    authenticate,
    requirePermission("mess-feedback:read"),
    validate({ query: feedbackSummaryQuerySchema }),
    asyncHandler(controller.getSummary),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("mess-feedback:read"),
    validate({ query: listMealFeedbackQuerySchema }),
    asyncHandler(controller.listFeedback),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("mess-feedback:update"),
    validate({ params: idParamSchema, body: updateMealFeedbackSchema }),
    asyncHandler(controller.updateFeedback),
  );

  return router;
}
