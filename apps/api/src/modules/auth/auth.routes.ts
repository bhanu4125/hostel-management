import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { AuthController } from "./auth.controller.js";
import type { AuthService } from "./auth.service.js";
import {
  changePasswordSchema,
  disableMfaSchema,
  enableMfaSchema,
  loginMfaSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
} from "./auth.validator.js";

export interface AuthRouterOptions {
  /** Applied to the credential endpoints (register/login/refresh). */
  rateLimiter?: RequestHandler;
  /** Refresh-token cookie attributes (Secure in production by default). */
  cookieOptions?: import("./auth.cookies.js").RefreshCookieOptions;
}

/**
 * Auth endpoints mounted at /api/v1/auth by the app factory.
 * `authenticate` is injected so the router does not know the token secret.
 */
export function createAuthRouter(
  service: AuthService,
  authenticate: RequestHandler,
  options: AuthRouterOptions = {},
): Router {
  const controller = new AuthController(service, options.cookieOptions ?? {});
  const router = Router();
  const limiter: RequestHandler[] = options.rateLimiter ? [options.rateLimiter] : [];

  router.post(
    "/register",
    ...limiter,
    validate({ body: registerSchema }),
    asyncHandler(controller.register),
  );
  router.post(
    "/login",
    ...limiter,
    validate({ body: loginSchema }),
    asyncHandler(controller.login),
  );
  router.post(
    "/login/mfa",
    ...limiter,
    validate({ body: loginMfaSchema }),
    asyncHandler(controller.loginWithMfa),
  );
  router.post(
    "/refresh",
    ...limiter,
    validate({ body: refreshSchema }),
    asyncHandler(controller.refresh),
  );
  router.post(
    "/logout",
    authenticate,
    validate({ body: logoutSchema }),
    asyncHandler(controller.logout),
  );
  router.get("/csrf", asyncHandler(controller.getCsrfToken));
  router.post(
    "/change-password",
    authenticate,
    validate({ body: changePasswordSchema }),
    asyncHandler(controller.changePassword),
  );
  router.post("/mfa/setup", authenticate, asyncHandler(controller.setupMfa));
  router.post(
    "/mfa/enable",
    authenticate,
    validate({ body: enableMfaSchema }),
    asyncHandler(controller.enableMfa),
  );
  router.post(
    "/mfa/disable",
    authenticate,
    validate({ body: disableMfaSchema }),
    asyncHandler(controller.disableMfa),
  );
  router.get("/sessions", authenticate, asyncHandler(controller.listSessions));
  router.delete(
    "/sessions/:id",
    authenticate,
    validate({ params: idParamSchema }),
    asyncHandler(controller.revokeSession),
  );
  router.get("/me", authenticate, asyncHandler(controller.me));

  return router;
}
