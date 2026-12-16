import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeesLedger, type FeesLedgerProps } from "./FeesLedger";
import type { FeeInvoiceView, ReceiptView } from "./fee-types";

const INVOICE: FeeInvoiceView = {
  id: "inv-1",
  studentId: "stu-1",
  invoiceNumber: "INV/2026-FALL/ABC12345/001",
  semester: "2026-Fall",
  rentMinor: 1_800_000,
  messMinor: 1_080_000,
  rebateMinor: 16_000,
  lateFineMinor: 10_000,
  amountMinor: 2_864_000,
  paidMinor: 1_000_000,
  balanceMinor: 1_874_000,
  dueDate: "2026-12-10",
  status: "OVERDUE",
  effectiveStatus: "OVERDUE",
  studentLabel: "Asha Rao (asha@example.com)",
};

const RECEIPT: ReceiptView = {
  invoiceId: "inv-1",
  invoiceNumber: INVOICE.invoiceNumber,
  studentId: "stu-1",
  semester: "2026-Fall",
  dueDate: "2026-12-10",
  status: "OVERDUE",
  lines: [
    { label: "Semester rent", amountMinor: 1_800_000 },
    { label: "Mess charges", amountMinor: 1_080_000 },
    { label: "Mess-cut rebate", amountMinor: -16_000 },
    { label: "Late fee", amountMinor: 10_000 },
  ],
  payments: [
    {
      id: "pay-1",
      invoiceId: "inv-1",
      amountMinor: 1_000_000,
      method: "UPI",
      reference: "TXN-1",
      paidAt: "2026-12-20T10:00:00.000Z",
    },
  ],
  totalMinor: 2_874_000,
  paidMinor: 1_000_000,
  balanceMinor: 1_874_000,
  currency: "INR",
  generatedAt: "2026-12-20T12:00:00.000Z",
  studentLabel: "Asha Rao (asha@example.com)",
};

function renderLedger(overrides: Partial<FeesLedgerProps> = {}) {
  const props: FeesLedgerProps = {
    invoices: [INVOICE],
    receipt: null,
    students: [{ id: "stu-1", label: "Asha Rao (asha@example.com)" }],
    canBill: true,
    canRecord: true,
    onGenerate: vi.fn(),
    onGenerateBatch: vi.fn(),
    onRecordPayment: vi.fn(),
    onViewReceipt: vi.fn(),
    onCloseReceipt: vi.fn(),
    ...overrides,
  };
  render(<FeesLedger {...props} />);
  return props;
}

describe("FeesLedger", () => {
  it("renders the ledger with balances, late fee, and overdue status", () => {
    renderLedger();
    expect(screen.getByText(INVOICE.invoiceNumber)).toBeTruthy();
    expect(screen.getByText("Overdue")).toBeTruthy();
    // Late fee column shows the accrued fine.
    expect(screen.getAllByText(/100\.00/).length).toBeGreaterThan(0);
  });

  it("generates an invoice converting rupees to minor units", async () => {
    const props = renderLedger();
    fireEvent.change(screen.getByLabelText("Rent per month (₹)"), { target: { value: "3000" } });
    fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2027-01-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate invoice" }));
    await waitFor(() => {
      expect(props.onGenerate).toHaveBeenCalledWith(
        expect.objectContaining({ rentMinorPerMonth: 300_000, semester: "2026-Fall", months: 6 }),
      );
    });
  });

  it("records a payment through the modal with overpay validation", async () => {
    const props = renderLedger();
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Amount (₹)"), {
      target: { value: "999999" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => {
      expect(within(dialog).getByRole("alert").textContent).toContain(
        "exceeds the outstanding balance",
      );
    });
    expect(props.onRecordPayment).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Amount (₹)"), {
      target: { value: "5000.50" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => {
      expect(props.onRecordPayment).toHaveBeenCalledWith(
        expect.objectContaining({ invoiceId: "inv-1", amountMinor: 500_050, method: "UPI" }),
      );
    });
  });

  it("renders the printable receipt with fine breakdown and payments", async () => {
    const props = renderLedger({ receipt: RECEIPT });
    expect(screen.getAllByText(/Mess-cut rebate/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/10 days overdue/).length).toBeGreaterThan(0);
    expect(screen.getByText(/TXN-1/)).toBeTruthy();
    expect(screen.getByText(/Balance due/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(props.onCloseReceipt).toHaveBeenCalledOnce();
  });

  it("hides billing controls for student viewers and shows empty state", () => {
    renderLedger({ canBill: false, canRecord: false, invoices: [] });
    expect(screen.queryByRole("button", { name: "Generate invoice" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Record payment" })).toBeNull();
    expect(screen.getByText(/No invoices yet/)).toBeTruthy();
  });
});
