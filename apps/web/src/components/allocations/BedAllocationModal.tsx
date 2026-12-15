"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import type { BedOption, StudentOption } from "./allocation-types";

export interface BedAllocationModalProps {
  open: boolean;
  mode: "assign" | "transfer";
  students: StudentOption[];
  /** Vacant beds the student can be moved into (assign & transfer share this). */
  vacantBeds: BedOption[];
  fixedStudentLabel?: string | undefined;
  onClose: () => void;
  onAssign: (values: {
    studentId: string;
    bedId: string;
    startDate: string;
    notes: string;
  }) => void;
  onTransfer: (values: { newBedId: string }) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/**
 * Assign/transfer bed dialog. Assign mode picks a student + vacant bed;
 * transfer mode (student implicitly fixed by their existing allocation)
 * picks the destination bed only.
 */
export function BedAllocationModal({
  open,
  mode,
  students,
  vacantBeds,
  fixedStudentLabel,
  onClose,
  onAssign,
  onTransfer,
}: BedAllocationModalProps) {
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [bedId, setBedId] = useState(vacantBeds[0]?.id ?? "");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (mode === "assign" && !studentId) {
      setError("Choose a student first");
      return;
    }
    if (!bedId) {
      setError("Choose a vacant bed first");
      return;
    }
    if (mode === "assign") {
      onAssign({ studentId, bedId, startDate, notes: notes.trim() });
    } else {
      onTransfer({ newBedId: bedId });
    }
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === "assign" ? "Assign bed" : "Transfer bed"}
      description={
        mode === "assign"
          ? "Allocate a vacant bed to a student. Double-booked beds are rejected by the API."
          : `Move ${fixedStudentLabel ?? "the student"} to another vacant bed.`
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {mode === "assign" ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="alloc-student" className="text-sm font-medium text-ink">
              Student
            </label>
            <select
              id="alloc-student"
              className={selectClass}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            >
              {students.length === 0 ? <option value="">No students available</option> : null}
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="alloc-bed" className="text-sm font-medium text-ink">
            Vacant bed
          </label>
          <select
            id="alloc-bed"
            className={selectClass}
            value={bedId}
            onChange={(e) => setBedId(e.target.value)}
          >
            {vacantBeds.length === 0 ? <option value="">No vacant beds</option> : null}
            {vacantBeds.map((bed) => (
              <option key={bed.id} value={bed.id}>
                {bed.label}
              </option>
            ))}
          </select>
        </div>
        {mode === "assign" ? (
          <>
            <Input
              label="Start date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <Input
              label="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Medical ground-floor preference"
            />
          </>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{mode === "assign" ? "Assign bed" : "Transfer"}</Button>
        </div>
      </form>
    </Modal>
  );
}
