"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FeeReceipt } from "./FeeReceipt";
import { GenerateInvoiceForm, type GenerateInvoiceFormProps } from "./GenerateInvoiceForm";
import { RecordPaymentModal, type RecordPaymentValues } from "./RecordPaymentModal";
import { formatINR } from "./fee-types";
import type { FeeInvoiceStatus, FeeInvoiceView, ReceiptView } from "./fee-types";

export interface FeesLedgerProps {
  invoices: FeeInvoiceView[];
  receipt: ReceiptView | null;
  students: { id: string; label: string }[];
  canBill: boolean;
  canRecord: boolean;
  isLoading?: boolean;
  onGenerate: GenerateInvoiceFormProps["onGenerate"];
  onGenerateBatch: GenerateInvoiceFormProps["onGenerateBatch"];
  onRecordPayment: (values: RecordPaymentValues) => void;
  onViewReceipt: (invoice: FeeInvoiceView) => void;
  onCloseReceipt: () => void;
}

function statusBadge(status: FeeInvoiceStatus) {
  if (status === "PAID") return <Badge tone="success">Paid</Badge>;
  if (status === "OVERDUE") return <Badge tone="danger">Overdue</Badge>;
  if (status === "PARTIALLY_PAID") return <Badge tone="warning">Partially paid</Badge>;
  if (status === "CANCELLED") return <Badge tone="neutral">Cancelled</Badge>;
  return <Badge tone="neutral">Unpaid</Badge>;
}

/**
 * Fees workspace: billing generation (accountant/admin), the ledger with
 * balances and fine-aware statuses, payment recording, and printable
 * receipts. Students see their own ledger read-only.
 */
export function FeesLedger({
  invoices,
  receipt,
  students,
  canBill,
  canRecord,
  isLoading = false,
  onGenerate,
  onGenerateBatch,
  onRecordPayment,
  onViewReceipt,
  onCloseReceipt,
}: FeesLedgerProps) {
  const [paying, setPaying] = useState<FeeInvoiceView | null>(null);

  const columns: DataTableColumn<FeeInvoiceView>[] = [
    {
      key: "invoiceNumber",
      header: "Invoice",
      render: (inv) => (
        <span>
          <span className="block font-medium">{inv.invoiceNumber}</span>
          <span className="block text-xs text-ink-muted">{inv.semester ?? "—"}</span>
        </span>
      ),
    },
    {
      key: "studentLabel",
      header: "Student",
      render: (inv) => inv.studentLabel ?? inv.studentId,
    },
    {
      key: "amountMinor",
      header: "Total",
      numeric: true,
      render: (inv) => formatINR(inv.amountMinor + inv.lateFineMinor),
    },
    {
      key: "paidMinor",
      header: "Paid",
      numeric: true,
      render: (inv) => formatINR(inv.paidMinor),
    },
    {
      key: "balanceMinor",
      header: "Balance",
      numeric: true,
      render: (inv) => (
        <span className={inv.balanceMinor > 0 ? "font-medium" : ""}>
          {formatINR(inv.balanceMinor)}
        </span>
      ),
    },
    {
      key: "lateFineMinor",
      header: "Late fee",
      numeric: true,
      render: (inv) =>
        inv.lateFineMinor > 0 ? (
          <span className="font-medium text-danger">{formatINR(inv.lateFineMinor)}</span>
        ) : (
          "—"
        ),
    },
    { key: "effectiveStatus", header: "Status", render: (inv) => statusBadge(inv.effectiveStatus) },
    {
      key: "actions",
      header: "Actions",
      render: (inv) => (
        <span className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => onViewReceipt(inv)}>
            Receipt
          </Button>
          {canRecord && inv.effectiveStatus !== "PAID" && inv.effectiveStatus !== "CANCELLED" ? (
            <Button variant="ghost" size="sm" onClick={() => setPaying(inv)}>
              Record payment
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Fee ledger</h2>
        <p className="text-sm text-ink-muted">
          Semester rent + mess charges, less approved mess-cut rebates, plus any late fee.
        </p>
      </div>

      {canBill ? (
        <div className="mb-6 max-w-2xl">
          <GenerateInvoiceForm
            students={students}
            onGenerate={onGenerate}
            onGenerateBatch={onGenerateBatch}
          />
        </div>
      ) : null}

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading fee ledger…
        </p>
      ) : (
        <DataTable
          caption="Fee invoices"
          columns={columns}
          rows={invoices}
          rowKey={(inv) => inv.id}
          emptyMessage="No invoices yet — generated semester bills will appear here."
        />
      )}

      {receipt ? (
        <div className="mt-6 max-w-2xl">
          <FeeReceipt receipt={receipt} onClose={onCloseReceipt} />
        </div>
      ) : null}

      <RecordPaymentModal
        invoice={paying}
        onClose={() => setPaying(null)}
        onSubmit={onRecordPayment}
      />
    </section>
  );
}
