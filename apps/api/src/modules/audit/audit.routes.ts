import { Router, type RequestHandler } from "express";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { AuditController } from "./audit.controller.js";
import type { AuditService } from "./audit.service.js";
import { idParamSchema } from "@hms/shared";
import { listAuditQuerySchema } from "./audit.validator.js";

/** Read-only audit trail endpoints (`/api/v1/audit-logs`). */
export function createAuditRouter(service: AuditService, authenticate: RequestHandler): Router {
  const controller = new AuditController(service);
  const router = Router();
  router.get(
    "/",
    authenticate,
    requirePermission("audit-logs:read"),
    validate({ query: listAuditQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("audit-logs:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getById),
  );
  return router;
}
