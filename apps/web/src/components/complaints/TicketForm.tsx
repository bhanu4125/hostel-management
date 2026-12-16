"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { CATEGORY_LABELS } from "./complaint-types";
import type { ComplaintCategory, ComplaintPriority } from "./complaint-types";

export interface TicketFormValues {
  category: ComplaintCategory;
  priority: ComplaintPriority;
  roomId: string | null;
  title: string;
  description: string;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

const CATEGORIES: ComplaintCategory[] = [
  "ELECTRICAL",
  "PLUMBING",
  "INTERNET",
  "FURNITURE",
  "HOUSEKEEPING",
  "CLEANLINESS",
  "MESS",
  "NOISE",
  "OTHER",
];

/** Student maintenance ticket submission form. */
export function TicketForm({
  rooms,
  onSubmit,
}: {
  rooms: { id: string; label: string }[];
  onSubmit: (values: TicketFormValues) => void;
}) {
  const [category, setCategory] = useState<ComplaintCategory>("ELECTRICAL");
  const [priority, setPriority] = useState<ComplaintPriority>("MEDIUM");
  const [roomId, setRoomId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError("Give the problem a short title (at least 3 characters)");
      return;
    }
    if (description.trim().length < 5) {
      setError("Describe the problem in a sentence or two");
      return;
    }
    onSubmit({
      category,
      priority,
      roomId: roomId || null,
      title: title.trim(),
      description: description.trim(),
    });
    setTitle("");
    setDescription("");
    setError(undefined);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Raise a maintenance ticket</CardTitle>
        <CardDescription>
          Pick the category and urgency — SLAs run from 4 hours (Urgent) to 72 hours (Low).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ticket-category" className="text-sm font-medium text-ink">
                Category
              </label>
              <select
                id="ticket-category"
                className={selectClass}
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
              >
                {CATEGORIES.map((key) => (
                  <option key={key} value={key}>
                    {CATEGORY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ticket-priority" className="text-sm font-medium text-ink">
                Priority
              </label>
              <select
                id="ticket-priority"
                className={selectClass}
                value={priority}
                onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
              >
                <option value="LOW">Low (72h)</option>
                <option value="MEDIUM">Medium (24h)</option>
                <option value="HIGH">High (12h)</option>
                <option value="URGENT">Urgent (4h)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ticket-room" className="text-sm font-medium text-ink">
                Room (optional)
              </label>
              <select
                id="ticket-room"
                className={selectClass}
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
              >
                <option value="">Not room-specific</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Input
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Fan stopped working"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ticket-description" className="text-sm font-medium text-ink">
              Description
            </label>
            <textarea
              id="ticket-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When did it start? Any noise, leakage, sparks…"
              rows={3}
              className="rounded-sm border border-hairline bg-surface px-3 py-2 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit">Submit ticket</Button>
        </form>
      </CardContent>
    </Card>
  );
}
