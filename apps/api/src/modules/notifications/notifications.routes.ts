import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { NotificationsController } from "./notifications.controller.js";
import type { NotificationsService } from "./notifications.service.js";
import { listNotificationsQuerySchema } from "./notifications.validator.js";

/**
 * Notification inbox (`/api/v1/notifications`) — always scoped to the
 * signed-in user. The live SSE stream mounts here in PR #70.
 */
export function createNotificationsRouter(
  service: NotificationsService,
  authenticate: RequestHandler,
): Router {
  const controller = new NotificationsController(service);
  const router = Router();

  router.get(
    "/unread-count",
    authenticate,
    requirePermission("notifications:read"),
    asyncHandler(controller.unreadCount),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("notifications:read"),
    validate({ query: listNotificationsQuerySchema }),
    asyncHandler(controller.listMine),
  );
  router.post(
    "/read-all",
    authenticate,
    requirePermission("notifications:update"),
    asyncHandler(controller.markAllRead),
  );
  router.patch(
    "/:id/read",
    authenticate,
    requirePermission("notifications:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.markRead),
  );

  return router;
}
