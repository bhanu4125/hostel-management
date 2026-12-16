import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { NoticesController } from "./notices.controller.js";
import type { NoticesService } from "./notices.service.js";
import {
  createNoticeSchema,
  noticesFeedQuerySchema,
  updateNoticeSchema,
} from "./notices.validator.js";

/**
 * Notice board (`/api/v1/notices`). Every role reads the feed (targeted in
 * the service); wardens/admins publish, pin, edit and delete.
 */
export function createNoticesRouter(service: NoticesService, authenticate: RequestHandler): Router {
  const controller = new NoticesController(service);
  const router = Router();

  router.get(
    "/",
    authenticate,
    requirePermission("notices:read"),
    validate({ query: noticesFeedQuerySchema }),
    asyncHandler(controller.getFeed),
  );
  router.post(
    "/",
    authenticate,
    requirePermission("notices:create"),
    validate({ body: createNoticeSchema }),
    asyncHandler(controller.createNotice),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("notices:update"),
    validate({ params: idParamSchema, body: updateNoticeSchema }),
    asyncHandler(controller.updateNotice),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("notices:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deleteNotice),
  );

  return router;
}
