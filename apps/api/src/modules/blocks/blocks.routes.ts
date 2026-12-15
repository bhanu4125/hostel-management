import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { BlocksController } from "./blocks.controller.js";
import type { BlocksService } from "./blocks.service.js";
import {
  blockIdParamSchema,
  createBlockSchema,
  createFloorSchema,
  floorIdParamSchema,
  listBlocksQuerySchema,
  listFloorsQuerySchema,
  updateBlockSchema,
  updateFloorSchema,
} from "./blocks.validator.js";

/**
 * Blocks (`/api/v1/blocks`) and floors (`/api/v1/floors`, plus the nested
 * `POST/GET /blocks/:blockId/floors`). Reads need `blocks:read`/`floors:read`
 * (students included); mutations need the matching create/update/delete
 * permission, which in practice means ADMIN and WARDEN.
 */
export function createBlocksRouter(service: BlocksService, authenticate: RequestHandler): Router {
  const controller = new BlocksController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("blocks:create"),
    validate({ body: createBlockSchema }),
    asyncHandler(controller.createBlock),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("blocks:read"),
    validate({ query: listBlocksQuerySchema }),
    asyncHandler(controller.listBlocks),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("blocks:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getBlock),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("blocks:update"),
    validate({ params: idParamSchema, body: updateBlockSchema }),
    asyncHandler(controller.updateBlock),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("blocks:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deactivateBlock),
  );
  router.post(
    "/:blockId/floors",
    authenticate,
    requirePermission("floors:create"),
    validate({ params: blockIdParamSchema, body: createFloorSchema }),
    asyncHandler(controller.createFloor),
  );
  router.get(
    "/:blockId/floors",
    authenticate,
    requirePermission("floors:read"),
    validate({ params: blockIdParamSchema, query: listFloorsQuerySchema }),
    asyncHandler(controller.listFloors),
  );

  return router;
}

export function createFloorsRouter(service: BlocksService, authenticate: RequestHandler): Router {
  const controller = new BlocksController(service);
  const router = Router();

  router.get(
    "/:id",
    authenticate,
    requirePermission("floors:read"),
    validate({ params: floorIdParamSchema }),
    asyncHandler(controller.getFloor),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("floors:update"),
    validate({ params: floorIdParamSchema, body: updateFloorSchema }),
    asyncHandler(controller.updateFloor),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("floors:delete"),
    validate({ params: floorIdParamSchema }),
    asyncHandler(controller.deactivateFloor),
  );

  return router;
}
