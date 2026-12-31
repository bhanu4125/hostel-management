export interface HealthPayload {
  status: "ok" | "degraded";
  uptimeSeconds: number;
  timestamp: string;
}

/**
 * Build a standardized health check response payload.
 */
export function buildHealthPayload(
  uptimeSeconds: number,
  healthy: boolean = true,
  now: Date = new Date(),
): HealthPayload {
  return {
    status: healthy ? "ok" : "degraded",
    uptimeSeconds: Math.max(0, Math.floor(uptimeSeconds)),
    timestamp: now.toISOString(),
  };
}
