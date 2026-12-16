import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { VisitorsController } from "./visitors.controller.js";
import type { VisitorsService } from "./visitors.service.js";
import {
  checkInVisitorSchema,
  createVisitorSchema,
  hostSearchQuerySchema,
  listVisitorsQuerySchema,
} from "./visitors.validator.js";

/**
 * Visitor log (`/api/v1/visitors`). Students pre-register their own visitors
 * and read their log; security (caretaker/warden/admin) checks visitors
 * in/out and searches host students.
 */
export function createVisitorsRouter(
  service: VisitorsService,
  authenticate: RequestHandler,
): Router {
  const controller = new VisitorsController(service);
  const router = Router();

  router.get(
    "/host-search",
    authenticate,
    requirePermission("visitors:read"),
    validate({ query: hostSearchQuerySchema }),
    asyncHandler(controller.searchHosts),
  );
  router.post(
    "/",
    authenticate,
    requirePermission("visitors:create"),
    validate({ body: createVisitorSchema }),
    asyncHandler(controller.createVisitor),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("visitors:read"),
    validate({ query: listVisitorsQuerySchema }),
    asyncHandler(controller.listVisitors),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("visitors:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getVisitor),
  );
  router.post(
    "/:id/check-in",
    authenticate,
    requirePermission("visitors:check-in"),
    validate({ params: idParamSchema, body: checkInVisitorSchema }),
    asyncHandler(controller.checkIn),
  );
  router.post(
    "/:id/check-out",
    authenticate,
    requirePermission("visitors:check-out"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.checkOut),
  );
  router.post(
    "/:id/cancel",
    authenticate,
    requirePermission("visitors:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.cancelVisitor),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("visitors:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deleteVisitor),
  );

  return router;
}
