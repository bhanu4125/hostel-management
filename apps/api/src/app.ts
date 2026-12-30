import cors from "cors";
import express, { type Express, type RequestHandler, type Router } from "express";
import helmet from "helmet";
import { csrfProtection } from "./middleware/csrf.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestLogger } from "./middleware/request-logger.js";
import { createHealthRouter } from "./modules/health/health.routes.js";

export interface AppDependencies {
  /** Auth router built by the caller (index.ts wires Prisma; tests use in-memory). */
  authRouter?: Router;
  usersRouter?: Router;
  auditRouter?: Router;
  blocksRouter?: Router;
  floorsRouter?: Router;
  roomsRouter?: Router;
  bedsRouter?: Router;
  allocationsRouter?: Router;
  waitlistRouter?: Router;
  roomSwapsRouter?: Router;
  occupancyRouter?: Router;
  gatePassesRouter?: Router;
  messMenusRouter?: Router;
  mealOptOutsRouter?: Router;
  messHeadcountRouter?: Router;
  messFeedbackRouter?: Router;
  complaintsRouter?: Router;
  feeInvoicesRouter?: Router;
  visitorsRouter?: Router;
  nightRollcallRouter?: Router;
  noticesRouter?: Router;
  executiveAnalyticsRouter?: Router;
  notificationsRouter?: Router;
  filesRouter?: Router;
  exportsRouter?: Router;
  metricsRouter?: Router;
  openApiRouter?: Router;
  /** Applied after the request logger so durations cover the full stack. */
  metricsMiddleware?: RequestHandler;
  /** Applied before feature routers so it can observe every mutation. */
  auditMiddleware?: RequestHandler;
  /** Browser origins allowed by the strict CORS allow-list (exact matches only). */
  corsOrigins?: string[];
}

/**
 * Builds the Express application without binding a port, so Supertest can
 * exercise it in-process. `src/index.ts` is the only place that listens.
 * Feature routers mount under /api/v1 as they land; /health stays at the
 * root for load-balancer and container probes.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      // The web client sends credentials (refresh-token cookie), so the
      // allow-listed origins must also be credentialed or browsers block it.
      credentials: true,
      origin: deps.corsOrigins ?? ["http://localhost:3000"],
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-CSRF-Token"],
      exposedHeaders: ["X-Request-Id"],
    }),
  );
  app.use(express.json());
  app.use(csrfProtection(deps.corsOrigins ?? ["http://localhost:3000"]));
  app.use(requestLogger());
  if (deps.metricsMiddleware) {
    app.use(deps.metricsMiddleware);
  }
  if (deps.auditMiddleware) {
    app.use(deps.auditMiddleware);
  }

  const healthRouter = createHealthRouter();
  app.use(healthRouter);
  app.use("/api/v1", healthRouter);

  if (deps.openApiRouter) {
    app.use("/api/v1", deps.openApiRouter);
  }
  if (deps.authRouter) {
    app.use("/api/v1/auth", deps.authRouter);
  }
  if (deps.usersRouter) {
    app.use("/api/v1/users", deps.usersRouter);
  }
  if (deps.auditRouter) {
    app.use("/api/v1/audit-logs", deps.auditRouter);
  }
  if (deps.blocksRouter) {
    app.use("/api/v1/blocks", deps.blocksRouter);
  }
  if (deps.floorsRouter) {
    app.use("/api/v1/floors", deps.floorsRouter);
  }
  if (deps.roomsRouter) {
    app.use("/api/v1/rooms", deps.roomsRouter);
  }
  if (deps.bedsRouter) {
    app.use("/api/v1/beds", deps.bedsRouter);
  }
  if (deps.allocationsRouter) {
    app.use("/api/v1/allocations", deps.allocationsRouter);
  }
  if (deps.waitlistRouter) {
    app.use("/api/v1/waitlist", deps.waitlistRouter);
  }
  if (deps.roomSwapsRouter) {
    app.use("/api/v1/room-swaps", deps.roomSwapsRouter);
  }
  if (deps.occupancyRouter) {
    app.use("/api/v1/occupancy", deps.occupancyRouter);
  }
  if (deps.gatePassesRouter) {
    app.use("/api/v1/gate-passes", deps.gatePassesRouter);
  }
  if (deps.messMenusRouter) {
    app.use("/api/v1/mess-menus", deps.messMenusRouter);
  }
  if (deps.mealOptOutsRouter) {
    app.use("/api/v1/meal-opt-outs", deps.mealOptOutsRouter);
  }
  if (deps.messHeadcountRouter) {
    app.use("/api/v1/mess-headcount", deps.messHeadcountRouter);
  }
  if (deps.messFeedbackRouter) {
    app.use("/api/v1/mess-feedback", deps.messFeedbackRouter);
  }
  if (deps.complaintsRouter) {
    app.use("/api/v1/complaints", deps.complaintsRouter);
  }
  if (deps.feeInvoicesRouter) {
    app.use("/api/v1/fee-invoices", deps.feeInvoicesRouter);
  }
  if (deps.visitorsRouter) {
    app.use("/api/v1/visitors", deps.visitorsRouter);
  }
  if (deps.nightRollcallRouter) {
    app.use("/api/v1/night-rollcall", deps.nightRollcallRouter);
  }
  if (deps.noticesRouter) {
    app.use("/api/v1/notices", deps.noticesRouter);
  }
  if (deps.executiveAnalyticsRouter) {
    app.use("/api/v1/executive-analytics", deps.executiveAnalyticsRouter);
  }
  if (deps.notificationsRouter) {
    app.use("/api/v1/notifications", deps.notificationsRouter);
  }
  if (deps.filesRouter) {
    app.use("/api/v1/files", deps.filesRouter);
  }
  if (deps.exportsRouter) {
    app.use("/api/v1/exports", deps.exportsRouter);
  }
  if (deps.metricsRouter) {
    app.use("/metrics", deps.metricsRouter);
    app.use("/api/v1/metrics", deps.metricsRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
