import type { NextFunction, Request, Response } from "express";
import { unauthorized } from "../../common/errors.js";
import type { AuthRepository } from "./auth.repository.js";
import { verifyAccessToken } from "./auth.security.js";
import type { AuthenticatedUser } from "./auth.types.js";

/**
 * Bearer-token authentication. Verifies the HS256 access token, then loads
 * the user so deactivated or deleted accounts lose access immediately —
 * a valid signature alone is never sufficient.
 */
export function authenticate(jwtSecret: string, repository: AuthRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const header = req.header("authorization") ?? "";
      const [scheme, token] = header.split(" ");
      if (scheme !== "Bearer" || !token) {
        throw unauthorized("Missing or malformed Authorization header");
      }
      let userId: string;
      try {
        userId = verifyAccessToken(token, jwtSecret).sub;
      } catch {
        throw unauthorized("Invalid or expired access token");
      }
      const user = await repository.findUserById(userId);
      if (!user || !user.isActive) {
        throw unauthorized("Account is unavailable");
      }
      const authenticated: AuthenticatedUser = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      };
      req.user = authenticated;
      next();
    } catch (error) {
      next(error);
    }
  };
}
