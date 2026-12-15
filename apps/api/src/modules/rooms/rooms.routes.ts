import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { RoomsController } from "./rooms.controller.js";
import type { RoomsService } from "./rooms.service.js";
import {
  createBedSchema,
  createRoomSchema,
  listBedsQuerySchema,
  listRoomsQuerySchema,
  roomIdParamSchema,
  setBedStatusSchema,
  setMaintenanceSchema,
  updateBedSchema,
  updateRoomSchema,
} from "./rooms.validator.js";

/**
 * Rooms (`/api/v1/rooms`, nested beds under `/rooms/:roomId/beds`) and beds
 * (`/api/v1/beds`). Reads need `rooms:read`/`beds:read`; mutations need the
 * matching create/update/delete permissions. Maintenance locking uses
 * `beds:update` (caretakers hold it).
 */
export function createRoomsRouter(service: RoomsService, authenticate: RequestHandler): Router {
  const controller = new RoomsController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("rooms:create"),
    validate({ body: createRoomSchema }),
    asyncHandler(controller.createRoom),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("rooms:read"),
    validate({ query: listRoomsQuerySchema }),
    asyncHandler(controller.listRooms),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("rooms:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getRoom),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("rooms:update"),
    validate({ params: idParamSchema, body: updateRoomSchema }),
    asyncHandler(controller.updateRoom),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("rooms:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deactivateRoom),
  );
  router.post(
    "/:roomId/beds",
    authenticate,
    requirePermission("beds:create"),
    validate({ params: roomIdParamSchema, body: createBedSchema }),
    asyncHandler(controller.createBed),
  );
  router.get(
    "/:roomId/beds",
    authenticate,
    requirePermission("beds:read"),
    validate({ params: roomIdParamSchema, query: listBedsQuerySchema }),
    asyncHandler(controller.listBeds),
  );

  return router;
}

export function createBedsRouter(service: RoomsService, authenticate: RequestHandler): Router {
  const controller = new RoomsController(service);
  const router = Router();

  router.get(
    "/:id",
    authenticate,
    requirePermission("beds:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getBed),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("beds:update"),
    validate({ params: idParamSchema, body: updateBedSchema }),
    asyncHandler(controller.updateBed),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("beds:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deactivateBed),
  );
  router.post(
    "/:id/maintenance",
    authenticate,
    requirePermission("beds:update"),
    validate({ params: idParamSchema, body: setMaintenanceSchema }),
    asyncHandler(controller.setMaintenance),
  );
  router.patch(
    "/:id/status",
    authenticate,
    requirePermission("beds:update"),
    validate({ params: idParamSchema, body: setBedStatusSchema }),
    asyncHandler(controller.setBedStatus),
  );

  return router;
}
