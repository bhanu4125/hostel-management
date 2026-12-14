export interface HealthStatus {
  status: "ok";
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
}

/** Process-level liveness payload; database/redis probes join in later PRs. */
export function getHealthStatus(
  environment: string = process.env["NODE_ENV"] ?? "development",
  now: Date = new Date(),
): HealthStatus {
  return {
    status: "ok",
    timestamp: now.toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    environment,
  };
}
