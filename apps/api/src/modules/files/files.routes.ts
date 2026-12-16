import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import multer from "multer";
import { idParamSchema, paginationQuerySchema } from "@hms/shared";
import { AppError } from "../../common/errors.js";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { FilesController } from "./files.controller.js";
import type { FilesService } from "./files.service.js";
import {
  listByEntityQuerySchema,
  uploadFileBodySchema,
  userIdParamSchema,
} from "./files.validator.js";

// Hard transport ceiling; the service enforces the (smaller) domain limit
// with a precise 413 so clients learn the real rule.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export function uploadSingleFile(req: Request, res: Response, next: NextFunction): void {
  upload.single("file")(req, res, (error: unknown) => {
    if (error) {
      next(
        new AppError(413, "PAYLOAD_TOO_LARGE", "Uploaded file exceeds the maximum allowed size"),
      );
      return;
    }
    next();
  });
}

/**
 * File storage (`/api/v1/files`): multipart upload, owner/staff download,
 * entity-scoped listing (avatars, attachments, gallery build on this).
 */
export function createFilesRouter(service: FilesService, authenticate: RequestHandler): Router {
  const controller = new FilesController(service);
  const router = Router();

  // Avatar routes must precede `/:id` so "avatar" is not parsed as a file id.
  router.post(
    "/avatar",
    authenticate,
    requirePermission("files:create"),
    uploadSingleFile,
    asyncHandler(controller.uploadAvatar),
  );
  router.get(
    "/avatar/:userId/content",
    authenticate,
    requirePermission("files:read"),
    validate({ params: userIdParamSchema }),
    asyncHandler(controller.downloadAvatar),
  );
  router.delete(
    "/avatar",
    authenticate,
    requirePermission("files:delete"),
    asyncHandler(controller.removeAvatar),
  );
  router.post(
    "/",
    authenticate,
    requirePermission("files:create"),
    uploadSingleFile,
    validate({ body: uploadFileBodySchema }),
    asyncHandler(controller.upload),
  );
  router.get(
    "/mine",
    authenticate,
    requirePermission("files:read"),
    validate({ query: paginationQuerySchema }),
    asyncHandler(controller.listMine),
  );
  router.get(
    "/gallery",
    authenticate,
    requirePermission("files:read"),
    validate({ query: paginationQuerySchema }),
    asyncHandler(controller.listGallery),
  );
  router.get(
    "/by-entity",
    authenticate,
    requirePermission("files:read"),
    validate({ query: listByEntityQuerySchema }),
    asyncHandler(controller.listByEntity),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("files:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getFile),
  );
  router.get(
    "/:id/content",
    authenticate,
    requirePermission("files:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.download),
  );
  router.delete(
    "/:id",
    authenticate,
    requirePermission("files:delete"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.deleteFile),
  );

  return router;
}
