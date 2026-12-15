"use client";

import { ActivePassCard } from "./ActivePassCard";
import { GatePassForm, type GatePassFormValues } from "./GatePassForm";
import { GatePassHistory } from "./GatePassHistory";
import type { GatePassView, QrIssueView } from "./gatepass-types";

export interface StudentGatePassProps {
  passes: GatePassView[];
  qrIssue: QrIssueView | null;
  isLoadingQr?: boolean;
  currentUserId: string;
  isStudent: boolean;
  canCreate: boolean;
  onCreate: (values: GatePassFormValues) => void;
  onCancel: (pass: GatePassView) => void;
  onShowQr: (pass: GatePassView) => void;
}

/**
 * Student gate-pass home: the live approved pass (with QR) on top, the
 * application form, then full history. Staff see the history read-only.
 */
export function StudentGatePass({
  passes,
  qrIssue,
  isLoadingQr = false,
  currentUserId,
  isStudent,
  canCreate,
  onCreate,
  onCancel,
  onShowQr,
}: StudentGatePassProps) {
  const activePass =
    passes.find((pass) => pass.id === qrIssue?.pass.id) ??
    passes.find((pass) => pass.status === "APPROVED") ??
    null;

  const showForm = isStudent && canCreate;

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Gate passes</h2>
        <p className="text-sm text-ink-muted">
          Apply below, get warden approval, then show your QR token at the gate.
        </p>
      </div>

      {activePass ? (
        <div className="mb-6">
          <ActivePassCard
            pass={activePass}
            qrToken={qrIssue && qrIssue.pass.id === activePass.id ? qrIssue.qrToken : null}
            isLoadingQr={isLoadingQr}
          />
        </div>
      ) : null}

      {showForm ? <GatePassForm onSubmit={onCreate} /> : null}

      <GatePassHistory
        passes={passes}
        currentUserId={currentUserId}
        isStudentView={isStudent}
        onCancel={onCancel}
        onShowQr={onShowQr}
      />
    </section>
  );
}
