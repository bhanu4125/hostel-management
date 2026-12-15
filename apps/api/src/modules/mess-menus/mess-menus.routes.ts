import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { MessMenusController } from "./mess-menus.controller.js";
import type { MessMenusService } from "./mess-menus.service.js";
import {
  createMessMenuSchema,
  dayMenuQuerySchema,
  listMessMenusQuerySchema,
  updateMessMenuSchema,
  weeklyMenuQuerySchema,
} from "./mess-menus.validator.js";

/**
 * Mess menus (`/api/v1/mess-menus`). Reads (incl. resolved day/week views)
 * need `mess-menus:read` (every role has it); mutations need
 * `mess-menus:create`/`mess-menus:update` (mess manager, warden, admin).
 * Deactivation rides on the update permission, as with beds.
 */
export function createMessMenusRouter(
  service: MessMenusService,
  authenticate: RequestHandler,
): Router {
  const controller = new MessMenusController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("mess-menus:create"),
    validate({ body: createMessMenuSchema }),
    asyncHandler(controller.createMenu),
  );
  router.get(
    "/weekly",
    authenticate,
    requirePermission("mess-menus:read"),
    validate({ query: weeklyMenuQuerySchema }),
    asyncHandler(controller.getWeeklyMenu),
  );
  router.get(
    "/day",
    authenticate,
    requirePermission("mess-menus:read"),
    validate({ query: dayMenuQuerySchema }),
    asyncHandler(controller.getDayMenu),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("mess-menus:read"),
    validate({ query: listMessMenusQuerySchema }),
    asyncHandler(controller.listMenus),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("mess-menus:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getMenu),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("mess-menus:update"),
    validate({ params: idParamSchema, body: updateMessMenuSchema }),
    asyncHandler(controller.updateMenu),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("mess-menus:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deactivateMenu),
  );

  return router;
}
