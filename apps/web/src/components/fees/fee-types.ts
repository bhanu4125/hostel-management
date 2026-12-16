export type FeeInvoiceStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";
export type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER";

export interface FeeInvoiceView {
  id: string;
  studentId: string;
  invoiceNumber: string;
  semester: string | null;
  rentMinor: number;
  messMinor: number;
  rebateMinor: number;
  lateFineMinor: number;
  amountMinor: number;
  paidMinor: number;
  balanceMinor: number;
  dueDate: string;
  status: FeeInvoiceStatus;
  effectiveStatus: FeeInvoiceStatus;
  studentLabel?: string;
}

export interface PaymentView {
  id: string;
  invoiceId: string;
  amountMinor: number;
  method: PaymentMethod;
  reference: string | null;
  paidAt: string;
}

export interface ReceiptView {
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  semester: string | null;
  dueDate: string;
  status: FeeInvoiceStatus;
  lines: { label: string; amountMinor: number }[];
  payments: PaymentView[];
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
  currency: "INR";
  generatedAt: string;
  studentLabel?: string;
}

export function formatINR(minor: number): string {
  const sign = minor < 0 ? "−" : "";
  return `${sign}₹${(Math.abs(minor) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function rupeesToMinor(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

export function overdueDaysLabel(dueDate: string, generatedAt: string): string {
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`).getTime();
  const gen = new Date(generatedAt.slice(0, 10) + "T00:00:00Z").getTime();
  const days = Math.max(0, Math.floor((gen - due) / 86_400_000));
  return days === 0 ? "On time" : `${days} day${days === 1 ? "" : "s"} overdue`;
}
