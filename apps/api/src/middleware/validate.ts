import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { AppError } from "../common/errors.js";

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

/**
 * Validates (and coerces) the declared request parts against Zod schemas.
 * Parsed values replace the raw inputs so downstream handlers only ever see
 * typed, sanitized data. Failures become a 422 AppError whose `details`
 * carry the Zod issues for the client to render field-by-field.
 */
export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as z.infer<
          NonNullable<ValidationSchemas["params"]>
        >;
      }
      if (schemas.query) {
        // Express query objects are read-only views; replace via a fresh
        // assignment the handler chain reads through req.query.
        Object.defineProperty(req, "query", {
          value: schemas.query.parse(req.query),
          writable: true,
          configurable: true,
        });
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body) as z.infer<NonNullable<ValidationSchemas["body"]>>;
      }
      next();
    } catch (error) {
      next(
        new AppError(
          422,
          "VALIDATION_ERROR",
          "Request validation failed",
          error instanceof ZodError ? error.issues : undefined,
        ),
      );
    }
  };
}

/** Wraps async handlers so rejected promises reach the error middleware. */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res, next).catch(next);
  };
}
