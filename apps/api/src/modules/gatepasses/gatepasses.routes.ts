import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import type { CurfewService } from "./gatepasses.curfew-service.js";
import { GatePassesController } from "./gatepasses.controller.js";
import type { GatePassesService } from "./gatepasses.service.js";
import {
  approveGatePassSchema,
  createGatePassSchema,
  curfewAlertsQuerySchema,
  listGatePassesQuerySchema,
  rejectGatePassSchema,
  verifyGatePassTokenSchema,
} from "./gatepasses.validator.js";

/**
 * Gate passes (`/api/v1/gate-passes`). Students create/view their own
 * (`gatepasses:create`/`gatepasses:read`); wardens and admins read all.
 * Approval, QR verification and curfew endpoints mount here in PRs #29–#31.
 */
export function createGatePassesRouter(
  service: GatePassesService,
  authenticate: RequestHandler,
  curfew?: CurfewService,
): Router {
  const controller = new GatePassesController(service, curfew);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("gatepasses:create"),
    validate({ body: createGatePassSchema }),
    asyncHandler(controller.createPass),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("gatepasses:read"),
    validate({ query: listGatePassesQuerySchema }),
    asyncHandler(controller.listPasses),
  );
  // Registered before /:id so "alerts" is not captured as a pass id.
  router.get(
    "/alerts",
    authenticate,
    requirePermission("gatepasses:read"),
    validate({ query: curfewAlertsQuerySchema }),
    asyncHandler(controller.getActiveAlerts),
  );
  router.post(
    "/verify/preview",
    authenticate,
    requirePermission("gatepasses:verify"),
    validate({ body: verifyGatePassTokenSchema }),
    asyncHandler(controller.previewByToken),
  );
  router.post(
    "/verify/checkout",
    authenticate,
    requirePermission("gatepasses:verify"),
    validate({ body: verifyGatePassTokenSchema }),
    asyncHandler(controller.checkoutByToken),
  );
  router.post(
    "/verify/checkin",
    authenticate,
    requirePermission("gatepasses:verify"),
    validate({ body: verifyGatePassTokenSchema }),
    asyncHandler(controller.checkinByToken),
  );
  router.get(
    "/:id/qr",
    authenticate,
    requirePermission("gatepasses:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.issueQrToken),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("gatepasses:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getPass),
  );
  router.post(
    "/:id/approve",
    authenticate,
    requirePermission("gatepasses:approve"),
    validate({ params: idParamSchema, body: approveGatePassSchema }),
    asyncHandler(controller.approvePass),
  );
  router.post(
    "/:id/reject",
    authenticate,
    requirePermission("gatepasses:reject"),
    validate({ params: idParamSchema, body: rejectGatePassSchema }),
    asyncHandler(controller.rejectPass),
  );
  router.post(
    "/:id/cancel",
    authenticate,
    // Owner (create) and warden/admin (read+) may both reach the service,
    // which enforces ownership/status rules.
    requirePermission("gatepasses:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.cancelPass),
  );

  return router;
}
