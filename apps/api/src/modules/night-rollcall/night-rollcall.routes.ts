import { Router, type RequestHandler } from "express";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { NightRollcallController } from "./night-rollcall.controller.js";
import type { NightRollcallService } from "./night-rollcall.service.js";
import {
  recordBatchSchema,
  rollcallListQuerySchema,
  rollcallSummaryQuerySchema,
} from "./night-rollcall.validator.js";

/**
 * Night roll-call (`/api/v1/night-rollcall`). Wardens and caretakers record
 * batches and read summaries (`attendance:*`); students have no access.
 */
export function createNightRollcallRouter(
  service: NightRollcallService,
  authenticate: RequestHandler,
): Router {
  const controller = new NightRollcallController(service);
  const router = Router();

  router.post(
    "/batch",
    authenticate,
    requirePermission("attendance:create"),
    validate({ body: recordBatchSchema }),
    asyncHandler(controller.recordBatch),
  );
  router.get(
    "/summary",
    authenticate,
    requirePermission("attendance:read"),
    validate({ query: rollcallSummaryQuerySchema }),
    asyncHandler(controller.getSummary),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("attendance:read"),
    validate({ query: rollcallListQuerySchema }),
    asyncHandler(controller.listRecords),
  );

  return router;
}
