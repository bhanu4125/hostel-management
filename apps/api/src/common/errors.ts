/**
 * Domain error type carrying an HTTP status and a stable machine-readable
 * code. Services throw these; the error-handling middleware renders them
 * into the shared API envelope. Unknown errors are never leaked to clients.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function notFound(resource = "Resource"): AppError {
  return new AppError(404, "NOT_FOUND", `${resource} not found`);
}

export function badRequest(message: string, details?: unknown): AppError {
  return new AppError(400, "BAD_REQUEST", message, details);
}

export function validationError(message: string, details?: unknown): AppError {
  return new AppError(422, "VALIDATION_ERROR", message, details);
}

export function unauthorized(message = "Authentication required"): AppError {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function forbidden(message = "You do not have permission to do this"): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

export function conflict(message: string, details?: unknown): AppError {
  return new AppError(409, "CONFLICT", message, details);
}
