import { detectCurfewAlerts, type CurfewOptions } from "./gatepasses.curfew.js";
import type { GatePassesRepository } from "./gatepasses.repository.js";
import type { ActiveAlertsResult, Actor } from "./gatepasses.types.js";

const SCAN_LIMIT = 10_000;

/**
 * Curfew alert reads. Scans APPROVED passes (still out / never left) and
 * recently USED passes (late returns) through the pure detector. Students
 * only ever see alerts for their own passes; staff see everyone.
 */
export class CurfewService {
  constructor(
    private readonly repository: GatePassesRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getActiveAlerts(actor: Actor, options: CurfewOptions = {}): Promise<ActiveAlertsResult> {
    const now = this.now();
    const [approved, used] = await Promise.all([
      this.repository.list({ page: 1, limit: SCAN_LIMIT, status: "APPROVED" }),
      this.repository.list({ page: 1, limit: SCAN_LIMIT, status: "USED" }),
    ]);
    const passes = [...approved.passes, ...used.passes].filter(
      (pass) => actor.role !== "STUDENT" || pass.studentId === actor.id,
    );
    const { active, lateReturns } = detectCurfewAlerts(passes, now, options);
    return { generatedAt: now, active, lateReturns };
  }
}
