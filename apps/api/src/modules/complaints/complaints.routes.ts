import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { ComplaintsController } from "./complaints.controller.js";
import type { ComplaintsService } from "./complaints.service.js";
import { uploadSingleFile } from "../files/files.routes.js";
import {
  assignComplaintSchema,
  attachmentParamsSchema,
  createComplaintSchema,
  listComplaintsQuerySchema,
  resolveComplaintSchema,
  updateComplaintSchema,
} from "./complaints.validator.js";

/**
 * Complaints (`/api/v1/complaints`). Students create/read/edit their own
 * while OPEN; staff read/manage all; deletion is warden/admin-only.
 * SLA breach and assignment endpoints mount here in PRs #44–#45.
 */
export function createComplaintsRouter(
  service: ComplaintsService,
  authenticate: RequestHandler,
): Router {
  const controller = new ComplaintsController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("complaints:create"),
    validate({ body: createComplaintSchema }),
    asyncHandler(controller.createComplaint),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("complaints:read"),
    validate({ query: listComplaintsQuerySchema }),
    asyncHandler(controller.listComplaints),
  );
  router.get(
    "/trashed",
    authenticate,
    requirePermission("complaints:read"),
    validate({ query: listComplaintsQuerySchema }),
    asyncHandler(controller.listTrashed),
  );
  router.post(
    "/:id/restore",
    authenticate,
    requirePermission("complaints:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.restoreComplaint),
  );
  router.get(
    "/sla/breaches",
    authenticate,
    requirePermission("complaints:read"),
    asyncHandler(controller.getBreaches),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("complaints:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getComplaint),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("complaints:update"),
    validate({ params: idParamSchema, body: updateComplaintSchema }),
    asyncHandler(controller.updateComplaint),
  );
  router.post(
    "/:id/assign",
    authenticate,
    requirePermission("complaints:assign"),
    validate({ params: idParamSchema, body: assignComplaintSchema }),
    asyncHandler(controller.assignComplaint),
  );
  router.post(
    "/:id/start",
    authenticate,
    requirePermission("complaints:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.startWork),
  );
  router.post(
    "/:id/resolve",
    authenticate,
    requirePermission("complaints:update"),
    validate({ params: idParamSchema, body: resolveComplaintSchema }),
    asyncHandler(controller.resolveComplaint),
  );
  router.post(
    "/:id/reopen",
    authenticate,
    requirePermission("complaints:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.reopenComplaint),
  );
  router.post(
    "/:id/close",
    authenticate,
    requirePermission("complaints:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.closeComplaint),
  );
  router.post(
    "/:id/attachments",
    authenticate,
    requirePermission("complaints:update"),
    uploadSingleFile,
    validate({ params: idParamSchema }),
    asyncHandler(controller.addAttachment),
  );
  router.get(
    "/:id/attachments",
    authenticate,
    requirePermission("complaints:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.listAttachments),
  );
  router.delete(
    "/:id/attachments/:fileId",
    authenticate,
    requirePermission("complaints:update"),
    validate({ params: attachmentParamsSchema }),
    asyncHandler(controller.removeAttachment),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("complaints:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deleteComplaint),
  );

  return router;
}
