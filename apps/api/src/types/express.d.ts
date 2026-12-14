import type { AuthenticatedUser } from "../modules/auth/auth.types.js";

declare global {
  namespace Express {
    interface Request {
      /** Correlation id assigned by the request-logger middleware. */
      requestId?: string;
      /** Set by the authenticate middleware after Bearer verification. */
      user?: AuthenticatedUser;
    }
  }
}

export {};
