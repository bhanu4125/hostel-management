import { Router, type RequestHandler } from "express";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { AuthController } from "./auth.controller.js";
import type { AuthService } from "./auth.service.js";
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from "./auth.validator.js";

/**
 * Auth endpoints mounted at /api/v1/auth by the app factory.
 * `authenticate` is injected so the router does not know the token secret.
 */
export function createAuthRouter(service: AuthService, authenticate: RequestHandler): Router {
  const controller = new AuthController(service);
  const router = Router();

  router.post("/register", validate({ body: registerSchema }), asyncHandler(controller.register));
  router.post("/login", validate({ body: loginSchema }), asyncHandler(controller.login));
  router.post("/refresh", validate({ body: refreshSchema }), asyncHandler(controller.refresh));
  router.post(
    "/logout",
    authenticate,
    validate({ body: logoutSchema }),
    asyncHandler(controller.logout),
  );
  router.get("/me", authenticate, asyncHandler(controller.me));

  return router;
}
