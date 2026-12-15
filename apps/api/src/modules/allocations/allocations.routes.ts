import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { AllocationsController } from "./allocations.controller.js";
import type { AllocationsService } from "./allocations.service.js";
import {
  assignBedSchema,
  listAllocationsQuerySchema,
  transferBedSchema,
  vacateBedSchema,
} from "./allocations.validator.js";

/**
 * Allocations (`/api/v1/allocations`). Reads need `allocations:read`;
 * assign/vacate/transfer need `allocations:create`/`allocations:update`;
 * cancellation needs `allocations:cancel`. In practice ADMIN and WARDEN.
 */
export function createAllocationsRouter(
  service: AllocationsService,
  authenticate: RequestHandler,
): Router {
  const controller = new AllocationsController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("allocations:create"),
    validate({ body: assignBedSchema }),
    asyncHandler(controller.assignBed),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("allocations:read"),
    validate({ query: listAllocationsQuerySchema }),
    asyncHandler(controller.listAllocations),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("allocations:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getAllocation),
  );
  router.post(
    "/:id/vacate",
    authenticate,
    requirePermission("allocations:update"),
    validate({ params: idParamSchema, body: vacateBedSchema }),
    asyncHandler(controller.vacateBed),
  );
  router.post(
    "/:id/transfer",
    authenticate,
    requirePermission("allocations:update"),
    validate({ params: idParamSchema, body: transferBedSchema }),
    asyncHandler(controller.transferBed),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("allocations:cancel"),
    validate({ params: idParamSchema, body: vacateBedSchema.optional() }),
    asyncHandler(controller.cancelAllocation),
  );

  return router;
}
