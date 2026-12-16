import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { FeeInvoiceRecord } from "./fee-invoices.types.js";

/**
 * Automated late-fine policy (pure): ₹50 per overdue calendar day, capped
 * at 20% of the invoice amount. Days are counted on UTC calendar dates so
 * a payment made any time on the due date itself is never fined.
 */
export const LATE_FINE_PER_DAY_MINOR = 5_000;
export const LATE_FINE_CAP_RATIO = 0.2;

export function overdueDays(dueDate: Date, now: Date): number {
  const diff = dateOnly(now).getTime() - dateOnly(dueDate).getTime();
  return Math.max(0, Math.floor(diff / 86_400_000));
}

export function calculateLateFine(
  invoice: Pick<FeeInvoiceRecord, "amountMinor" | "dueDate">,
  now: Date,
): number {
  const days = overdueDays(invoice.dueDate, now);
  if (days === 0) return 0;
  const raw = days * LATE_FINE_PER_DAY_MINOR;
  const cap = Math.floor(invoice.amountMinor * LATE_FINE_CAP_RATIO);
  return Math.min(raw, cap);
}

/** Assessed fine never shrinks: once charged it stays on the invoice. */
export function assessLateFine(
  invoice: Pick<FeeInvoiceRecord, "amountMinor" | "dueDate" | "lateFineMinor">,
  now: Date,
): number {
  return Math.max(invoice.lateFineMinor, calculateLateFine(invoice, now));
}
