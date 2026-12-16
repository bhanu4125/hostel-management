"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { AUDIENCE_LABELS } from "./notice-types";
import type { NoticeAudience, NoticeView } from "./notice-types";

export interface CreateNoticeValues {
  title: string;
  body: string;
  audience: NoticeAudience;
  blockId?: string;
  floorId?: string;
  isPinned: boolean;
  expiresAt?: string;
}

export interface NoticeBoardProps {
  notices: NoticeView[];
  blocks: { id: string; label: string }[];
  floors: { id: string; label: string }[];
  canPublish: boolean;
  isLoading?: boolean;
  onCreate: (values: CreateNoticeValues) => void;
  onTogglePin: (notice: NoticeView) => void;
  onDelete: (notice: NoticeView) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

/** Noticeboard feed (pinned first from the API) plus the publish form for wardens. */
export function NoticeBoard({
  notices,
  blocks,
  floors,
  canPublish,
  isLoading = false,
  onCreate,
  onTogglePin,
  onDelete,
}: NoticeBoardProps) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<NoticeAudience>("ALL");
  const [blockId, setBlockId] = useState(blocks[0]?.id ?? "");
  const [floorId, setFloorId] = useState(floors[0]?.id ?? "");
  const [isPinned, setIsPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError("Give the notice a short title");
      return;
    }
    if (body.trim().length < 5) {
      setError("Write a sentence or two of detail");
      return;
    }
    onCreate({
      title: title.trim(),
      body: body.trim(),
      audience,
      ...(audience === "BLOCK" ? { blockId } : {}),
      ...(audience === "FLOOR" ? { floorId } : {}),
      isPinned,
      ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
    });
    setTitle("");
    setBody("");
    setError(undefined);
  }

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Noticeboard</h2>
        <p className="text-sm text-ink-muted">
          Announcements for the whole hostel, your block, or your floor — pinned posts stay on top.
        </p>
      </div>

      {canPublish ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Publish a notice</CardTitle>
            <CardDescription>Target the whole hostel, one block, or one floor.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="notice-audience" className="text-sm font-medium text-ink">
                    Audience
                  </label>
                  <select
                    id="notice-audience"
                    className={selectClass}
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as NoticeAudience)}
                  >
                    <option value="ALL">All hostel</option>
                    <option value="BLOCK">A specific block</option>
                    <option value="FLOOR">A specific floor</option>
                  </select>
                </div>
                {audience === "BLOCK" ? (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="notice-block" className="text-sm font-medium text-ink">
                      Block
                    </label>
                    <select
                      id="notice-block"
                      className={selectClass}
                      value={blockId}
                      onChange={(e) => setBlockId(e.target.value)}
                    >
                      {blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {audience === "FLOOR" ? (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="notice-floor" className="text-sm font-medium text-ink">
                      Floor
                    </label>
                    <select
                      id="notice-floor"
                      className={selectClass}
                      value={floorId}
                      onChange={(e) => setFloorId(e.target.value)}
                    >
                      {floors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <Input
                  label="Expires (optional)"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
                <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Pin to top
                </label>
              </div>
              <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="notice-body" className="text-sm font-medium text-ink">
                  Announcement
                </label>
                <textarea
                  id="notice-body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={3}
                  placeholder="Water maintenance on Sunday, 9am–12pm…"
                  className="rounded-sm border border-hairline bg-surface px-3 py-2 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm font-medium text-danger">
                  {error}
                </p>
              ) : null}
              <Button type="submit">Publish notice</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading notices…
        </p>
      ) : notices.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-muted">
          No notices for you right now — check back soon.
        </p>
      ) : (
        <ul className="space-y-3">
          {notices.map((notice) => (
            <li key={notice.id} className="rounded-md border border-hairline bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                {notice.isPinned ? <Badge tone="accent">📌 Pinned</Badge> : null}
                <Badge tone="neutral">
                  {AUDIENCE_LABELS[notice.audience]}
                  {notice.audience === "BLOCK" && notice.blockLabel
                    ? ` · ${notice.blockLabel}`
                    : ""}
                  {notice.audience === "FLOOR" && notice.floorLabel
                    ? ` · ${notice.floorLabel}`
                    : ""}
                </Badge>
                <h3 className="font-serif text-lg font-semibold">{notice.title}</h3>
                {canPublish ? (
                  <span className="ml-auto flex gap-2 print:hidden">
                    <Button variant="ghost" size="sm" onClick={() => onTogglePin(notice)}>
                      {notice.isPinned ? "Unpin" : "Pin"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onDelete(notice)}>
                      Delete
                    </Button>
                  </span>
                ) : null}
              </div>
              <p className="mt-2 whitespace-pre-line text-sm">{notice.body}</p>
              <p className="mt-2 text-xs text-ink-muted">
                {new Date(notice.createdAt).toLocaleString()}
                {notice.expiresAt
                  ? ` · expires ${new Date(notice.expiresAt).toLocaleString()}`
                  : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
