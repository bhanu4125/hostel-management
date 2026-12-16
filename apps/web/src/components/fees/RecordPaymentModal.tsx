"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { formatINR, rupeesToMinor } from "./fee-types";
import type { FeeInvoiceView, PaymentMethod } from "./fee-types";

export interface RecordPaymentValues {
  invoiceId: string;
  amountMinor: number;
  method: PaymentMethod;
  reference: string;
}

export interface RecordPaymentModalProps {
  invoice: FeeInvoiceView | null;
  onClose: () => void;
  onSubmit: (values: RecordPaymentValues) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/** Record a payment against an invoice (amounts in ₹, converted to paise). */
export function RecordPaymentModal({ invoice, onClose, onSubmit }: RecordPaymentModalProps) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!invoice) return;
    const amountMinor = rupeesToMinor(amount);
    if (amountMinor <= 0) {
      setError("Enter a positive amount");
      return;
    }
    if (amountMinor > invoice.balanceMinor) {
      setError(`Amount exceeds the outstanding balance of ${formatINR(invoice.balanceMinor)}`);
      return;
    }
    onSubmit({ invoiceId: invoice.id, amountMinor, method, reference: reference.trim() });
    setAmount("");
    setReference("");
    setError(undefined);
    onClose();
  }

  return (
    <Modal
      open={invoice !== null}
      onClose={onClose}
      title="Record payment"
      description={
        invoice
          ? `${invoice.invoiceNumber} · balance ${formatINR(invoice.balanceMinor)}`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Amount (₹)"
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pay-method" className="text-sm font-medium text-ink">
            Method
          </label>
          <select
            id="pay-method"
            className={selectClass}
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          >
            <option value="UPI">UPI</option>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
          </select>
        </div>
        <Input
          label="Reference (optional)"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="Transaction / receipt no."
        />
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Record payment</Button>
        </div>
      </form>
    </Modal>
  );
}
