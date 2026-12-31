import { randomUUID } from "node:crypto";

/**
 * Return an existing non-empty request ID or generate a new UUID v4.
 */
export function resolveRequestId(headerValue?: string | string[]): string {
  if (typeof headerValue === "string" && headerValue.trim().length > 0) {
    return headerValue.trim();
  }
  return randomUUID();
}
