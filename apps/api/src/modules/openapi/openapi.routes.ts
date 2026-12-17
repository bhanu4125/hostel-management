import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import { asyncHandler } from "../../middleware/validate.js";

const SPEC_PATH = fileURLToPath(new URL("../../../openapi.json", import.meta.url));

/** Parsed once at module load; the spec is static content shipped in-repo. */
let cachedSpec: unknown = null;

async function loadSpec(): Promise<unknown> {
  if (cachedSpec === null) {
    cachedSpec = JSON.parse(await readFile(SPEC_PATH, "utf8")) as unknown;
  }
  return cachedSpec;
}

/**
 * OpenAPI document (`GET /api/v1/openapi.json`) — the machine-readable
 * contract for the API, also rendered by the web API reference (PR #91).
 */
export function createOpenApiRouter(): Router {
  const router = Router();
  router.get(
    "/openapi.json",
    asyncHandler(async (_req, res) => {
      res.status(200).json(await loadSpec());
    }),
  );
  return router;
}
