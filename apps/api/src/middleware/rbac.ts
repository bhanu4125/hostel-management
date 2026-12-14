import type { NextFunction, Request, Response } from "express";
import { hasAllPermissions, hasPermission, type Permission, type Role } from "@hms/shared";
import { forbidden, unauthorized } from "../common/errors.js";

/**
 * Authorization guards. They assume `authenticate` already ran and attached
 * `req.user`; used standalone they still fail closed with 401.
 */

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized("Authentication required"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(forbidden(`This action requires one of: ${roles.join(", ")}`));
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized("Authentication required"));
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      next(forbidden(`Missing permission: ${permission}`));
      return;
    }
    next();
  };
}

export function requireAllPermissions(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized("Authentication required"));
      return;
    }
    if (!hasAllPermissions(req.user.role, permissions)) {
      next(forbidden(`Missing permissions: ${permissions.join(", ")}`));
      return;
    }
    next();
  };
}
