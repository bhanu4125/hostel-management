import { validationError } from "../../common/errors.js";
import { computeForecast } from "./mess-headcount.forecast.js";
import type { MessHeadcountRepository } from "./mess-headcount.repository.js";
import type { HeadcountForecast } from "./mess-headcount.types.js";

/**
 * Daily headcount forecast: active residents (ACTIVE bed allocations) minus
 * students on approved gate-pass leave covering the date, minus per-meal
 * opt-outs. The snapshot math is pure (`mess-headcount.forecast.ts`); this
 * service only validates the date and loads the snapshot.
 */
export class MessHeadcountService {
  constructor(
    private readonly repository: MessHeadcountRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getForecast(dateValue: string): Promise<HeadcountForecast> {
    const date = new Date(`${dateValue}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      throw validationError("date must be a valid YYYY-MM-DD date");
    }
    const snapshot = await this.repository.getSnapshot(date);
    return computeForecast(dateValue, snapshot, this.now());
  }
}
