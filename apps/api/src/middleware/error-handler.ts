import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { failure } from "@hms/shared";
import { AppError } from "../common/errors.js";

/**
 * Terminal error middleware. Renders, in priority order:
 *  - AppError domain errors with their status/code,
 *  - ZodErrors that escaped a validator as 422 with field issues,
 *  - everything else as a generic 500 (message never leaked).
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    res.status(error.statusCode).json(failure(error.code, error.message, error.details));
    return;
  }

  if (error instanceof ZodError) {
    res.status(422).json(failure("VALIDATION_ERROR", "Request validation failed", error.issues));
    return;
  }

  // Unexpected failures are logged with their stack for operators but the
  // client only ever sees a generic message.
  console.error(error);
  res.status(500).json(failure("INTERNAL_ERROR", "Internal server error"));
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json(failure("NOT_FOUND", `Route ${req.method} ${req.path} not found`));
}
