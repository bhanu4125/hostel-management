import type { NextFunction, Request, Response } from "express";
import { failure } from "@hms/shared";
import type { KeyValueStore } from "../cache/redis-client.js";

export interface RateLimitOptions {
  /** Window length in seconds. */
  windowSeconds: number;
  /** Max requests per key per window. */
  max: number;
  store: KeyValueStore;
  /** Bucket isolation; defaults to client IP + route path. */
  keyGenerator?: (req: Request) => string;
  /** Key prefix; useful when one store backs several limiters. */
  prefix?: string;
}

/**
 * Fixed-window rate limiter on the shared key/value store (Redis in
 * production, memory in dev/tests).
 *
 * Behaviour: every request increments its bucket; the first request in a
 * window arms the expiry. Responses always carry `X-RateLimit-*` headers;
 * over-limit requests get a 429 envelope plus `Retry-After`. Store outages
 * fail open (request proceeds, error logged) — availability of the API
 * ranks above limiter precision.
 */
export function rateLimit(options: RateLimitOptions) {
  const prefix = options.prefix ?? "ratelimit";
  const keyGenerator =
    options.keyGenerator ?? ((req: Request) => `${req.ip ?? "unknown"}:${req.path}`);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = `${prefix}:${keyGenerator(req)}`;
    try {
      const count = await options.store.incr(key);
      if (count === 1) {
        await options.store.expire(key, options.windowSeconds);
      }
      const remaining = Math.max(0, options.max - count);
      const ttl = await options.store.ttl(key);
      const retryAfter = ttl > 0 ? ttl : options.windowSeconds;
      res.setHeader("X-RateLimit-Limit", String(options.max));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(Math.floor(Date.now() / 1000) + retryAfter));

      if (count > options.max) {
        res.setHeader("Retry-After", String(retryAfter));
        res
          .status(429)
          .json(failure("RATE_LIMITED", `Too many requests; retry after ${retryAfter} seconds`));
        return;
      }
      next();
    } catch (error) {
      console.error("Rate limiter store unavailable; failing open", error);
      next();
    }
  };
}
