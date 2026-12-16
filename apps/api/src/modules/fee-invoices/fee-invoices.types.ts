export type FeeInvoiceStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";

export interface FeeInvoiceRecord {
  id: string;
  studentId: string;
  issuedById: string | null;
  invoiceNumber: string;
  semester: string | null;
  description: string | null;
  rentMinor: number;
  messMinor: number;
  rebateMinor: number;
  lateFineMinor: number;
  /** Total payable before payments/fines: rent + mess − rebate. */
  amountMinor: number;
  paidMinor: number;
  dueDate: Date;
  status: FeeInvoiceStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface FeeInvoiceView extends Omit<FeeInvoiceRecord, "status"> {
  status: FeeInvoiceStatus;
  /** Stored status with OVERDUE derived from dueDate when unpaid (PR #50). */
  effectiveStatus: FeeInvoiceStatus;
  balanceMinor: number;
}

export interface FeeInvoiceListQuery {
  page: number;
  limit: number;
  studentId?: string;
  status?: FeeInvoiceStatus;
  semester?: string;
}

export interface FeeInvoiceListResult {
  invoices: FeeInvoiceRecord[];
  total: number;
}

export interface CreateFeeInvoiceInput {
  studentId: string;
  issuedById: string | null;
  invoiceNumber: string;
  semester: string | null;
  description: string | null;
  rentMinor: number;
  messMinor: number;
  rebateMinor: number;
  dueDate: Date;
}

export type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER";

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  studentId: string;
  amountMinor: number;
  method: PaymentMethod;
  reference: string | null;
  paidAt: Date;
  recordedById: string;
  createdAt: Date;
}

export interface ReceiptPayload {
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  semester: string | null;
  dueDate: Date;
  status: FeeInvoiceStatus;
  lines: { label: string; amountMinor: number }[];
  payments: PaymentRecord[];
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
  currency: "INR";
  generatedAt: Date;
}

export interface Actor {
  id: string;
  role: string;
}
