import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { WaitlistController } from "./waitlist.controller.js";
import type { WaitlistService } from "./waitlist.service.js";
import {
  joinWaitlistSchema,
  listWaitlistQuerySchema,
  promoteBedSchema,
} from "./waitlist.validator.js";

/**
 * Waitlist (`/api/v1/waitlist`). Students join for themselves
 * (`waitlist:create`); warden/admin join/promote/cancel for anyone.
 * Promotion normally happens automatically on vacate; `POST /promote` is
 * the manual ops trigger.
 */
export function createWaitlistRouter(
  service: WaitlistService,
  authenticate: RequestHandler,
): Router {
  const controller = new WaitlistController(service);
  const router = Router();

  router.post(
    "/promote",
    authenticate,
    requirePermission("waitlist:update"),
    validate({ body: promoteBedSchema }),
    asyncHandler(controller.promoteBed),
  );
  router.post(
    "/",
    authenticate,
    requirePermission("waitlist:create"),
    validate({ body: joinWaitlistSchema }),
    asyncHandler(controller.joinWaitlist),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("waitlist:read"),
    validate({ query: listWaitlistQuerySchema }),
    asyncHandler(controller.listWaitlist),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("waitlist:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getEntry),
  );
  router.post(
    "/:id/cancel",
    authenticate,
    requirePermission("waitlist:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.cancelEntry),
  );

  return router;
}
