import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

if (process.env["NODE_ENV"] !== "test") {
  const envPath = resolve(process.cwd(), ".env");
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

/**
 * Environment validated once at boot. The API refuses to start with a
 * malformed configuration instead of failing obscurely on first request.
 * Secrets fall back to clearly-marked development defaults so tests and
 * local scaffolding run without a hand-written .env; production must set
 * JWT_SECRET explicitly (enforced by the refine below).
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().max(65535).default(4000),
  DATABASE_URL: z.string().url().optional(),
  REDIS_URL: z.string().url().optional(),
  JWT_SECRET: z.string().min(16).default("dev-only-secret-change-me-32-chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default("15m"),
  JWT_REFRESH_EXPIRES_IN_DAYS: z.coerce.number().int().positive().default(30),
  /** Comma-separated browser origins allowed by CORS (strict allow-list). */
  WEB_ORIGIN: z.string().optional(),
  /** Root directory for locally stored uploaded files. */
  FILE_STORAGE_DIR: z.string().optional(),
});

export function parseCorsOrigins(value: string | undefined): string[] {
  const origins = (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return origins.length > 0 ? origins : ["http://localhost:3000"];
}

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid API environment: ${issues}`);
  }
  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.JWT_SECRET === "dev-only-secret-change-me-32-chars"
  ) {
    throw new Error("JWT_SECRET must be set explicitly in production");
  }
  return parsed.data;
}

export const env: Env = parseEnv();
