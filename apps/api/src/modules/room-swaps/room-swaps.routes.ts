import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { RoomSwapsController } from "./room-swaps.controller.js";
import type { RoomSwapsService } from "./room-swaps.service.js";
import {
  listRoomSwapsQuerySchema,
  rejectRoomSwapSchema,
  submitRoomSwapSchema,
} from "./room-swaps.validator.js";

/**
 * Room swaps (`/api/v1/room-swaps`). Students submit/accept/cancel their own
 * (`room-swaps:create`/`room-swaps:update`); wardens approve/reject.
 */
export function createRoomSwapsRouter(
  service: RoomSwapsService,
  authenticate: RequestHandler,
): Router {
  const controller = new RoomSwapsController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("room-swaps:create"),
    validate({ body: submitRoomSwapSchema }),
    asyncHandler(controller.submit),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("room-swaps:read"),
    validate({ query: listRoomSwapsQuerySchema }),
    asyncHandler(controller.listSwaps),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("room-swaps:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getSwap),
  );
  router.post(
    "/:id/accept",
    authenticate,
    requirePermission("room-swaps:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.accept),
  );
  router.post(
    "/:id/cancel",
    authenticate,
    requirePermission("room-swaps:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.cancel),
  );
  router.post(
    "/:id/approve",
    authenticate,
    requirePermission("room-swaps:approve"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.approve),
  );
  router.post(
    "/:id/reject",
    authenticate,
    requirePermission("room-swaps:reject"),
    validate({ params: idParamSchema, body: rejectRoomSwapSchema }),
    asyncHandler(controller.reject),
  );

  return router;
}
