"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { rupeesToMinor } from "./fee-types";

export interface GenerateInvoiceValues {
  studentId?: string;
  semester: string;
  months: number;
  rentMinorPerMonth: number;
  messMinorPerMonth?: number | undefined;
  rebateMonth?: string | undefined;
  dueDate: string;
}

export interface GenerateInvoiceFormProps {
  students: { id: string; label: string }[];
  onGenerate: (values: GenerateInvoiceValues) => void;
  onGenerateBatch: (values: Omit<GenerateInvoiceValues, "studentId">) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/** Semester invoice generator: single student or all residents, rebate auto-deducted server-side. */
export function GenerateInvoiceForm({
  students,
  onGenerate,
  onGenerateBatch,
}: GenerateInvoiceFormProps) {
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [semester, setSemester] = useState("2026-Fall");
  const [months, setMonths] = useState("6");
  const [rentPerMonth, setRentPerMonth] = useState("");
  const [messPerMonth, setMessPerMonth] = useState("");
  const [rebateMonth, setRebateMonth] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (mode === "single" && !studentId) {
      setError("Choose a student first");
      return;
    }
    if (!semester.trim()) {
      setError("Semester label is required");
      return;
    }
    if (!dueDate) {
      setError("Choose a due date");
      return;
    }
    const parsedMonths = Number(months);
    if (!Number.isInteger(parsedMonths) || parsedMonths < 1 || parsedMonths > 12) {
      setError("Months must be between 1 and 12");
      return;
    }
    const values: GenerateInvoiceValues = {
      semester: semester.trim(),
      months: parsedMonths,
      rentMinorPerMonth: rupeesToMinor(rentPerMonth),
      ...(messPerMonth ? { messMinorPerMonth: rupeesToMinor(messPerMonth) } : {}),
      ...(rebateMonth ? { rebateMonth } : {}),
      dueDate,
    };
    if (mode === "single") onGenerate({ ...values, studentId });
    else onGenerateBatch(values);
    setError(undefined);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Generate invoice</CardTitle>
        <CardDescription>
          Mess-cut rebates for the rebate month are deducted automatically from the mess component.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink" id="gen-mode-label">
              Audience
            </span>
            <div className="flex gap-2" role="radiogroup" aria-labelledby="gen-mode-label">
              {(["single", "batch"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={mode === option}
                  onClick={() => setMode(option)}
                  className={`rounded-sm border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-accent ${
                    mode === option
                      ? "border-accent/50 bg-accent/10 text-accent-strong"
                      : "border-hairline bg-surface text-ink hover:bg-surface-secondary"
                  }`}
                >
                  {option === "single" ? "Single student" : "All residents"}
                </button>
              ))}
            </div>
          </div>

          {mode === "single" ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="gen-student" className="text-sm font-medium text-ink">
                Student
              </label>
              <select
                id="gen-student"
                className={selectClass}
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
              >
                {students.length === 0 ? <option value="">No students available</option> : null}
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Semester"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              required
            />
            <Input
              label="Months"
              type="number"
              min={1}
              max={12}
              value={months}
              onChange={(e) => setMonths(e.target.value)}
              required
            />
            <Input
              label="Rent per month (₹)"
              type="number"
              min={0}
              step="0.01"
              value={rentPerMonth}
              onChange={(e) => setRentPerMonth(e.target.value)}
              required
            />
            <Input
              label="Mess per month (₹, optional)"
              type="number"
              min={0}
              step="0.01"
              value={messPerMonth}
              onChange={(e) => setMessPerMonth(e.target.value)}
              hint="Defaults to ₹1,800/month."
            />
            <Input
              label="Rebate month (optional)"
              type="month"
              value={rebateMonth}
              onChange={(e) => setRebateMonth(e.target.value)}
              hint="Defaults to the due-date month."
            />
            <Input
              label="Due date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit">
            {mode === "single" ? "Generate invoice" : "Generate for all residents"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
