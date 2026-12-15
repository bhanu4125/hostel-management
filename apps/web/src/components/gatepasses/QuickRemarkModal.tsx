"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import type { GatePassView } from "./gatepass-types";
import { TYPE_LABELS, formatWindow } from "./gatepass-types";

export interface QuickRemarkModalProps {
  pass: GatePassView | null;
  action: "approve" | "reject";
  onClose: () => void;
  onSubmit: (pass: GatePassView, text: string) => void;
}

/**
 * Quick-remark dialog for warden decisions: optional remarks on approve,
 * mandatory reason on reject. Text is validated before it reaches the API.
 */
export function QuickRemarkModal({ pass, action, onClose, onSubmit }: QuickRemarkModalProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!pass) return;
    if (action === "reject" && text.trim().length < 3) {
      setError("Give the student a short reason (at least 3 characters)");
      return;
    }
    onSubmit(pass, text.trim());
    setText("");
    setError(undefined);
    onClose();
  }

  return (
    <Modal
      open={pass !== null}
      onClose={onClose}
      title={action === "approve" ? "Approve gate pass" : "Reject gate pass"}
      description={
        pass
          ? `${pass.studentLabel ?? pass.studentId} · ${TYPE_LABELS[pass.type]} · ${formatWindow(pass)}`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label={action === "approve" ? "Remarks (optional)" : "Rejection reason"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            action === "approve"
              ? "e.g. Return before 10pm please"
              : "e.g. Exam week — stay on campus"
          }
          error={error}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={action === "reject" ? "primary" : "primary"}>
            {action === "approve" ? "Approve pass" : "Reject pass"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
