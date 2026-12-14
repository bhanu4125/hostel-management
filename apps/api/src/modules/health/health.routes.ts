import { Router } from "express";
import { healthController } from "./health.controller.js";

export function createHealthRouter(): Router {
  const router = Router();
  router.get("/health", healthController);
  return router;
}
