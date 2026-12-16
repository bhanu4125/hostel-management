"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { hasPermission } from "@hms/shared";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { apiClient, type AuthUser } from "@/lib/api-client";
import { FeesLedger } from "@/components/fees/FeesLedger";
import type { GenerateInvoiceValues } from "@/components/fees/GenerateInvoiceForm";
import type { RecordPaymentValues } from "@/components/fees/RecordPaymentModal";
import type { FeeInvoiceView, ReceiptView } from "@/components/fees/fee-types";

interface StudentRow {
  id: string;
  fullName: string;
  email: string;
}

/** Fees container: ledger (role-scoped server-side), generation, payments, receipts. */
export default function FeesPage() {
  const queryClient = useQueryClient();
  const [receiptInvoiceId, setReceiptInvoiceId] = useState("");

  const meQuery = useQuery<AuthUser>({
    queryKey: ["auth", "me"],
    queryFn: () => apiClient.get<AuthUser>("/auth/me"),
  });
  const me = meQuery.data;
  const canReadUsers = me ? hasPermission(me.role, "users:read") : false;

  const invoicesQuery = useQuery<FeeInvoiceView[]>({
    queryKey: ["fee-invoices"],
    queryFn: () => apiClient.get<FeeInvoiceView[]>("/fee-invoices?page=1&limit=100"),
    enabled: me !== undefined,
  });

  const studentsQuery = useQuery<StudentRow[]>({
    queryKey: ["fee-students"],
    queryFn: () =>
      apiClient.get<StudentRow[]>("/users?page=1&limit=100&role=STUDENT&isActive=true"),
    enabled: canReadUsers,
  });

  const receiptQuery = useQuery<ReceiptView>({
    queryKey: ["fee-receipt", receiptInvoiceId],
    queryFn: () => apiClient.get<ReceiptView>(`/fee-invoices/${receiptInvoiceId}/receipt`),
    enabled: Boolean(receiptInvoiceId),
  });

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["fee-invoices"] }),
      queryClient.invalidateQueries({ queryKey: ["fee-receipt"] }),
    ]);

  const generateMutation = useMutation({
    mutationFn: (values: GenerateInvoiceValues) =>
      apiClient.post("/fee-invoices", {
        studentId: values.studentId,
        semester: values.semester,
        months: values.months,
        rentMinorPerMonth: values.rentMinorPerMonth,
        messMinorPerMonth: values.messMinorPerMonth ?? null,
        rebateMonth: values.rebateMonth ?? null,
        dueDate: values.dueDate,
      }),
    onSuccess: () => void invalidate(),
  });
  const batchMutation = useMutation({
    mutationFn: (values: Omit<GenerateInvoiceValues, "studentId">) =>
      apiClient.post("/fee-invoices/generate-batch", {
        semester: values.semester,
        months: values.months,
        rentMinorPerMonth: values.rentMinorPerMonth,
        messMinorPerMonth: values.messMinorPerMonth ?? null,
        rebateMonth: values.rebateMonth ?? null,
        dueDate: values.dueDate,
      }),
    onSuccess: () => void invalidate(),
  });
  const paymentMutation = useMutation({
    mutationFn: (values: RecordPaymentValues) =>
      apiClient.post(`/fee-invoices/${values.invoiceId}/payments`, {
        amountMinor: values.amountMinor,
        method: values.method,
        reference: values.reference || null,
      }),
    onSuccess: () => void invalidate(),
  });

  const studentLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of studentsQuery.data ?? []) map.set(s.id, `${s.fullName} (${s.email})`);
    return map;
  }, [studentsQuery.data]);

  const invoices = useMemo(
    () =>
      (invoicesQuery.data ?? []).map((inv) => ({
        ...inv,
        studentLabel: studentLabelById.get(inv.studentId) ?? inv.studentId,
      })),
    [invoicesQuery.data, studentLabelById],
  );

  const receipt = receiptQuery.data
    ? {
        ...receiptQuery.data,
        studentLabel:
          studentLabelById.get(receiptQuery.data.studentId) ?? receiptQuery.data.studentId,
      }
    : null;

  const students = useMemo(
    () =>
      (studentsQuery.data ?? []).map((s) => ({
        id: s.id,
        label: `${s.fullName} (${s.email})`,
      })),
    [studentsQuery.data],
  );

  return (
    <RoleGuard user={me} permission="fee-invoices:read">
      {invoicesQuery.isError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          Could not load the fee ledger.
        </p>
      ) : (
        <FeesLedger
          invoices={invoices}
          receipt={receipt}
          students={students}
          canBill={me ? hasPermission(me.role, "fee-invoices:create") : false}
          canRecord={me ? hasPermission(me.role, "fee-invoices:record-payment") : false}
          isLoading={invoicesQuery.isLoading}
          onGenerate={(values) => generateMutation.mutate(values)}
          onGenerateBatch={(values) => batchMutation.mutate(values)}
          onRecordPayment={(values) => paymentMutation.mutate(values)}
          onViewReceipt={(inv) => setReceiptInvoiceId(inv.id)}
          onCloseReceipt={() => setReceiptInvoiceId("")}
        />
      )}
    </RoleGuard>
  );
}
