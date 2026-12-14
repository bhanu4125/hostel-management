import express, { type Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestLogger } from "./middleware/request-logger.js";
import { createHealthRouter } from "./modules/health/health.routes.js";

/**
 * Builds the Express application without binding a port, so Supertest can
 * exercise it in-process. `src/index.ts` is the only place that listens.
 * Feature routers mount under /api/v1 as they land; /health stays at the
 * root for load-balancer and container probes.
 */
export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  app.use(requestLogger());

  const healthRouter = createHealthRouter();
  app.use(healthRouter);
  app.use("/api/v1", healthRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
