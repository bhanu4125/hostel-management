"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { MEAL_LABELS, MEAL_TYPES } from "./mess-types";
import type { MealType } from "./mess-types";
import { WEEKDAY_LABELS, type MessMenuEntryView } from "./manager-types";

export interface MenuEditorValues {
  dayOfWeek?: number | undefined;
  specialDate?: string | undefined;
  mealType: MealType;
  items: string;
  effectiveFrom?: string | undefined;
  effectiveTo?: string | undefined;
}

export interface MenuEditorProps {
  entries: MessMenuEntryView[];
  isLoading?: boolean;
  onCreate: (values: MenuEditorValues) => void;
  onUpdate: (entry: MessMenuEntryView, values: MenuEditorValues) => void;
  onDeactivate: (entry: MessMenuEntryView) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

function scheduleLabel(entry: MessMenuEntryView): string {
  return entry.specialDate
    ? `Special · ${entry.specialDate}`
    : `Weekly · ${WEEKDAY_LABELS[entry.dayOfWeek]}`;
}

function rangeLabel(entry: MessMenuEntryView): string {
  if (entry.specialDate) return "One-off";
  const from = entry.effectiveFrom?.slice(0, 10) ?? "…";
  const to = entry.effectiveTo?.slice(0, 10) ?? "…";
  return `${from} → ${to}`;
}

/** Menu schedule editor: weekly recurring entries and one-off special dates. */
export function MenuEditor({
  entries,
  isLoading = false,
  onCreate,
  onUpdate,
  onDeactivate,
}: MenuEditorProps) {
  const [editing, setEditing] = useState<MessMenuEntryView | null>(null);
  const [kind, setKind] = useState<"weekly" | "special">("weekly");
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [specialDate, setSpecialDate] = useState("");
  const [mealType, setMealType] = useState<MealType>("BREAKFAST");
  const [items, setItems] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function startEdit(entry: MessMenuEntryView): void {
    setEditing(entry);
    setKind(entry.specialDate ? "special" : "weekly");
    setDayOfWeek(entry.dayOfWeek);
    setSpecialDate(entry.specialDate?.slice(0, 10) ?? "");
    setMealType(entry.mealType);
    setItems(entry.items);
    setEffectiveFrom(entry.effectiveFrom?.slice(0, 10) ?? "");
    setEffectiveTo(entry.effectiveTo?.slice(0, 10) ?? "");
    setError(undefined);
  }

  function resetForm(): void {
    setEditing(null);
    setItems("");
    setSpecialDate("");
    setEffectiveFrom("");
    setEffectiveTo("");
    setError(undefined);
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!items.trim()) {
      setError("Describe the menu items first");
      return;
    }
    if (kind === "special" && !specialDate) {
      setError("Pick the special date");
      return;
    }
    const values: MenuEditorValues = {
      mealType,
      items: items.trim(),
      ...(kind === "weekly"
        ? { dayOfWeek, specialDate: undefined }
        : { specialDate, dayOfWeek: undefined }),
      ...(effectiveFrom ? { effectiveFrom } : {}),
      ...(effectiveTo ? { effectiveTo } : {}),
    };
    if (editing) onUpdate(editing, values);
    else onCreate(values);
    resetForm();
  }

  const columns: DataTableColumn<MessMenuEntryView>[] = [
    { key: "schedule", header: "Schedule", render: (e) => scheduleLabel(e) },
    { key: "mealType", header: "Meal", render: (e) => MEAL_LABELS[e.mealType] },
    { key: "items", header: "Items", render: (e) => e.items },
    { key: "range", header: "Effective", render: (e) => rangeLabel(e) },
    {
      key: "isActive",
      header: "Status",
      render: (e) =>
        e.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (e) => (
        <span className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => startEdit(e)}>
            Edit
          </Button>
          {e.isActive ? (
            <Button variant="ghost" size="sm" onClick={() => onDeactivate(e)}>
              Deactivate
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? "Edit menu entry" : "Menu editor"}</CardTitle>
        <CardDescription>
          Weekly entries recur by weekday; special dates override the weekly menu for one day.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="mb-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink" id="menu-kind-label">
              Entry type
            </span>
            <div className="flex gap-2" role="radiogroup" aria-labelledby="menu-kind-label">
              {(["weekly", "special"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={kind === option}
                  onClick={() => setKind(option)}
                  className={`rounded-sm border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-accent ${
                    kind === option
                      ? "border-accent/50 bg-accent/10 text-accent-strong"
                      : "border-hairline bg-surface text-ink hover:bg-surface-secondary"
                  }`}
                >
                  {option === "weekly" ? "Weekly recurring" : "Special date"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {kind === "weekly" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="menu-day" className="text-sm font-medium text-ink">
                  Weekday
                </label>
                <select
                  id="menu-day"
                  className={selectClass}
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                >
                  {WEEKDAY_LABELS.map((label, i) => (
                    <option key={label} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <Input
                label="Special date"
                type="date"
                value={specialDate}
                onChange={(e) => setSpecialDate(e.target.value)}
              />
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="menu-meal" className="text-sm font-medium text-ink">
                Meal
              </label>
              <select
                id="menu-meal"
                className={selectClass}
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
              >
                {MEAL_TYPES.map((meal) => (
                  <option key={meal} value={meal}>
                    {MEAL_LABELS[meal]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="menu-items" className="text-sm font-medium text-ink">
              Items
            </label>
            <textarea
              id="menu-items"
              value={items}
              onChange={(e) => setItems(e.target.value)}
              placeholder="Idli, sambar, chutney…"
              rows={2}
              className="rounded-sm border border-hairline bg-surface px-3 py-2 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>

          {kind === "weekly" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Effective from (optional)"
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
              />
              <Input
                label="Effective to (optional)"
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <Button type="submit">{editing ? "Save changes" : "Add menu entry"}</Button>
            {editing ? (
              <Button type="button" variant="secondary" onClick={resetForm}>
                Cancel edit
              </Button>
            ) : null}
          </div>
        </form>

        {isLoading ? (
          <p role="status" className="py-6 text-center text-sm text-ink-muted">
            Loading menu entries…
          </p>
        ) : (
          <DataTable
            caption="Menu schedule entries"
            columns={columns}
            rows={entries}
            rowKey={(e) => e.id}
            emptyMessage="No menu entries yet — add the first weekly entry above."
          />
        )}
      </CardContent>
    </Card>
  );
}
