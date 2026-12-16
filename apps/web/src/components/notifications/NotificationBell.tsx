"use client";

import { useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationBellProps {
  /** Injectable for tests; defaults to the real API + SSE transport. */
  fetchNotifications?: () => Promise<NotificationItem[]>;
  subscribeLive?: (onNotification: (item: NotificationItem) => void) => void;
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
}

const API_BASE = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000/api/v1";

async function defaultFetchNotifications(): Promise<NotificationItem[]> {
  return apiClient.get<NotificationItem[]>("/notifications?page=1&limit=20");
}

/**
 * Header bell: unread badge, dropdown inbox, live updates over SSE.
 * Fetches are best-effort — a failing notification endpoint never breaks
 * the shell.
 */
export function NotificationBell({
  fetchNotifications = defaultFetchNotifications,
  subscribeLive,
  onMarkRead,
  onMarkAllRead,
}: NotificationBellProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);

  const fetchedRef = useRef(false);
  useEffect(() => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    let cancelled = false;
    fetchNotifications()
      .then((list) => {
        if (cancelled) return;
        // Merge so a live-pushed item arriving mid-fetch is not clobbered.
        setItems((current) => {
          const fetchedIds = new Set(list.map((i) => i.id));
          const liveOnly = current.filter((i) => !fetchedIds.has(i.id));
          return [...liveOnly, ...list];
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (subscribeLive) {
      subscribeLive((item) => {
        setItems((current) => [item, ...current.filter((i) => i.id !== item.id)]);
      });
      return undefined;
    }
    if (typeof EventSource === "undefined") return undefined;
    const token = tokenStore.getAccessToken();
    if (!token) return undefined;
    const source = new EventSource(
      `${API_BASE}/notifications/stream?accessToken=${encodeURIComponent(token)}`,
    );
    const handler = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as NotificationItem;
        if (data.id && data.title) {
          setItems((current) => [data, ...current.filter((i) => i.id !== data.id)]);
        }
      } catch {
        // ready/heartbeat frames carry no notification payload
      }
    };
    source.addEventListener("notification", handler);
    return () => {
      source.removeEventListener("notification", handler);
      source.close();
    };
  }, [subscribeLive]);

  const unread = items.filter((i) => !i.isRead).length;

  async function handleMarkRead(item: NotificationItem): Promise<void> {
    setItems((current) => current.map((i) => (i.id === item.id ? { ...i, isRead: true } : i)));
    if (onMarkRead) {
      onMarkRead(item.id);
      return;
    }
    try {
      await apiClient.patch(`/notifications/${item.id}/read`, {});
    } catch {
      // best-effort
    }
  }

  async function handleMarkAll(): Promise<void> {
    setItems((current) => current.map((i) => ({ ...i, isRead: true })));
    if (onMarkAllRead) {
      onMarkAllRead();
      return;
    }
    try {
      await apiClient.post("/notifications/read-all", {});
    } catch {
      // best-effort
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-sm border border-hairline px-3 py-1.5 text-sm hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
      >
        🔔
        {unread > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white"
          >
            {unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-40 mt-2 w-80 rounded-md border border-hairline bg-surface shadow-none"
        >
          <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 ? (
              <button
                type="button"
                className="text-xs font-medium text-accent hover:text-accent-strong"
                onClick={() => void handleMarkAll()}
              >
                Mark all read
              </button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-ink-muted">No notifications yet.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-hairline overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(item)}
                    className={`block w-full px-4 py-3 text-left hover:bg-surface-secondary ${
                      item.isRead ? "text-ink-muted" : "text-ink"
                    }`}
                  >
                    <span className="block text-sm font-medium">
                      {!item.isRead ? "● " : ""}
                      {item.title}
                    </span>
                    <span className="mt-0.5 block text-sm">{item.body}</span>
                    <span className="mt-1 block text-xs text-ink-muted">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
