"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatINR, overdueDaysLabel } from "./fee-types";
import type { ReceiptView } from "./fee-types";

export interface FeeReceiptProps {
  receipt: ReceiptView;
  onPrint?: () => void;
  onClose?: () => void;
}

function statusBadge(status: ReceiptView["status"]) {
  if (status === "PAID") return <Badge tone="success">Paid</Badge>;
  if (status === "OVERDUE") return <Badge tone="danger">Overdue</Badge>;
  if (status === "PARTIALLY_PAID") return <Badge tone="warning">Partially paid</Badge>;
  if (status === "CANCELLED") return <Badge tone="neutral">Cancelled</Badge>;
  return <Badge tone="neutral">Unpaid</Badge>;
}

/** Printable editorial fee receipt: priced lines, fine breakdown, payment history. */
export function FeeReceipt({ receipt, onPrint, onClose }: FeeReceiptProps) {
  const handlePrint = () => {
    if (onPrint) onPrint();
    else if (typeof window !== "undefined") window.print();
  };

  return (
    <article
      aria-label={`Fee receipt ${receipt.invoiceNumber}`}
      className="rounded-md border border-hairline bg-surface p-6 print:border-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <p className="font-serif text-2xl font-semibold">Hostel Management System</p>
          <p className="text-sm text-ink-muted">
            Fee receipt · {receipt.invoiceNumber}
            {receipt.semester ? ` · ${receipt.semester}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          {statusBadge(receipt.status)}
          <Button variant="secondary" size="sm" onClick={handlePrint}>
            Print receipt
          </Button>
          {onClose ? (
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">Billed to</dt>
          <dd className="font-medium">{receipt.studentLabel ?? receipt.studentId}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Due date</dt>
          <dd className="font-medium">
            {receipt.dueDate.slice(0, 10)} ·{" "}
            {overdueDaysLabel(receipt.dueDate, receipt.generatedAt)}
          </dd>
        </div>
      </dl>

      <table className="mt-5 w-full border-collapse text-sm">
        <caption className="sr-only">Invoice charges</caption>
        <thead>
          <tr className="border-b border-hairline text-left">
            <th scope="col" className="py-2 font-semibold">
              Description
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {receipt.lines.map((line) => (
            <tr key={line.label} className="border-b border-hairline/70">
              <td className="py-2">
                {line.label}
                {line.label === "Late fee" && line.amountMinor > 0 ? (
                  <span className="ml-2 text-xs text-danger">
                    ({overdueDaysLabel(receipt.dueDate, receipt.generatedAt)})
                  </span>
                ) : null}
              </td>
              <td
                className={`py-2 text-right tabular-nums ${line.amountMinor < 0 ? "text-success" : ""}`}
              >
                {formatINR(line.amountMinor)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-hairline font-semibold">
            <td className="py-2">Total payable</td>
            <td className="py-2 text-right tabular-nums">{formatINR(receipt.totalMinor)}</td>
          </tr>
          <tr>
            <td className="py-1 text-ink-muted">Paid</td>
            <td className="py-1 text-right tabular-nums">{formatINR(receipt.paidMinor)}</td>
          </tr>
          <tr className="font-semibold">
            <td className="py-1">Balance due</td>
            <td className="py-1 text-right tabular-nums">{formatINR(receipt.balanceMinor)}</td>
          </tr>
        </tfoot>
      </table>

      <h4 className="mt-5 text-sm font-semibold uppercase tracking-wide text-ink-muted">
        Payments
      </h4>
      {receipt.payments.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">No payments recorded yet.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {receipt.payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                {new Date(payment.paidAt).toLocaleString()} · {payment.method}
                {payment.reference ? ` · ${payment.reference}` : ""}
              </span>
              <span className="tabular-nums font-medium">{formatINR(payment.amountMinor)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-ink-muted">
        Generated {new Date(receipt.generatedAt).toLocaleString()} · Amounts in INR.
      </p>
    </article>
  );
}
