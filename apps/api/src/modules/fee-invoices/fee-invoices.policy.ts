import { validationError } from "../../common/errors.js";

/**
 * Fee computation policy (pure, integer minor units — paise).
 * An invoice totals rent + mess − approved mess-cut rebates. The mess
 * component defaults to a standard monthly mess charge when the caller
 * does not supply one.
 */
export const DEFAULT_MESS_MINOR_PER_MONTH = 180_000; // ₹1,800.00

export interface InvoiceTotalsInput {
  rentMinorPerMonth: number;
  messMinorPerMonth: number;
  months: number;
  rebateMinor: number;
}

export interface InvoiceTotals {
  rentMinor: number;
  messMinor: number;
  rebateMinor: number;
  amountMinor: number;
}

export function computeInvoiceTotals(input: InvoiceTotalsInput): InvoiceTotals {
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > 12) {
    throw validationError("months must be an integer between 1 and 12");
  }
  if (input.rentMinorPerMonth < 0 || input.messMinorPerMonth < 0 || input.rebateMinor < 0) {
    throw validationError("Fee amounts cannot be negative");
  }
  const rentMinor = input.rentMinorPerMonth * input.months;
  const messMinor = input.messMinorPerMonth * input.months;
  if (input.rebateMinor > messMinor) {
    throw validationError("Mess rebate cannot exceed the total mess charges for the term");
  }
  return {
    rentMinor,
    messMinor,
    rebateMinor: input.rebateMinor,
    amountMinor: rentMinor + messMinor - input.rebateMinor,
  };
}

export function generateInvoiceNumber(
  semester: string,
  studentId: string,
  sequence: number,
): string {
  const safeSemester = semester
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "-")
    .toUpperCase();
  const studentShort = studentId.replace(/-/g, "").slice(0, 8).toUpperCase();
  return `INV/${safeSemester}/${studentShort}/${String(sequence).padStart(3, "0")}`;
}

export function effectiveStatus(
  record: Pick<FeeInvoiceRecordLike, "status" | "dueDate">,
  now: Date,
): FeeInvoiceRecordLike["status"] {
  if (
    (record.status === "UNPAID" || record.status === "PARTIALLY_PAID") &&
    now.getTime() > record.dueDate.getTime()
  ) {
    return "OVERDUE";
  }
  return record.status;
}

export interface FeeInvoiceRecordLike {
  status: "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";
  dueDate: Date;
}
