import { Router, type RequestHandler } from "express";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { ExportsController } from "./exports.controller.js";
import type { ExportsService } from "./exports.service.js";
import { exportComplaintsQuerySchema } from "./exports.validator.js";

/**
 * CSV exports (`/api/v1/exports`): staff reporting downloads. Permission
 * mirrors the underlying resource reads (users:read / complaints:read).
 */
export function createExportsRouter(service: ExportsService, authenticate: RequestHandler): Router {
  const controller = new ExportsController(service);
  const router = Router();

  router.get(
    "/users",
    authenticate,
    requirePermission("users:read"),
    asyncHandler(controller.exportUsers),
  );
  router.get(
    "/complaints",
    authenticate,
    requirePermission("complaints:read"),
    validate({ query: exportComplaintsQuerySchema }),
    asyncHandler(controller.exportComplaints),
  );

  return router;
}
