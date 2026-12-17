import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { uploadSingleFile } from "../files/files.routes.js";
import { UsersController } from "./users.controller.js";
import type { UsersService } from "./users.service.js";
import {
  assignRoleSchema,
  createUserSchema,
  listUsersQuerySchema,
  setUserStatusSchema,
  updateUserSchema,
} from "./users.validator.js";

/**
 * User administration routes (`/api/v1/users`).
 * Reads need `users:read`; mutations need `users:create`/`users:update`.
 * Own-profile PATCH only needs authentication.
 */
export function createUsersRouter(service: UsersService, authenticate: RequestHandler): Router {
  const controller = new UsersController(service);
  const router = Router();

  router.post(
    "/",
    authenticate,
    requirePermission("users:create"),
    validate({ body: createUserSchema }),
    asyncHandler(controller.createUser),
  );
  router.post(
    "/import",
    authenticate,
    requirePermission("users:create"),
    uploadSingleFile,
    asyncHandler(controller.importUsers),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("users:read"),
    validate({ query: listUsersQuerySchema }),
    asyncHandler(controller.listUsers),
  );
  router.patch(
    "/me",
    authenticate,
    validate({ body: updateUserSchema }),
    asyncHandler(controller.updateOwnProfile),
  );
  // Personal-data endpoints (any authenticated user, own record only) must
  // precede `/:id` routes.
  router.get("/me/data-export", authenticate, asyncHandler(controller.exportMyData));
  router.delete("/me", authenticate, asyncHandler(controller.eraseMyAccount));
  router.delete(
    "/:id",
    authenticate,
    requirePermission("users:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.eraseUser),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("users:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getUser),
  );
  router.patch(
    "/:id",
    authenticate,
    requirePermission("users:update"),
    validate({ params: idParamSchema, body: updateUserSchema }),
    asyncHandler(controller.updateUser),
  );
  router.patch(
    "/:id/role",
    authenticate,
    requirePermission("users:update"),
    validate({ params: idParamSchema, body: assignRoleSchema }),
    asyncHandler(controller.assignRole),
  );
  router.patch(
    "/:id/status",
    authenticate,
    requirePermission("users:update"),
    validate({ params: idParamSchema, body: setUserStatusSchema }),
    asyncHandler(controller.setStatus),
  );

  return router;
}
