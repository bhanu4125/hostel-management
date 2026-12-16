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
import type { EmailService } from "./notifications.email.js";

export interface NotificationsRouterOptions {
  jwtSecret?: string;
  emailService?: EmailService;
}

export function createNotificationsRouter(
  service: NotificationsService,
  authenticate: RequestHandler,
  options: NotificationsRouterOptions = {},
): Router {
  const controller = new NotificationsController(service, options.jwtSecret, options.emailService);
  const router = Router();

  // Auth is verified inside the handler (query-token support for EventSource).
  router.get("/stream", asyncHandler(controller.stream));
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
    "/emails/process",
    authenticate,
    requirePermission("notifications:update"),
    asyncHandler(controller.processEmails),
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
