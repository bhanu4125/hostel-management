import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NotificationBell, type NotificationItem } from "./NotificationBell";

const ITEMS: NotificationItem[] = [
  {
    id: "n1",
    title: "Complaint resolved",
    body: "Fan fixed",
    entityType: "Complaint",
    entityId: "c-1",
    isRead: false,
    createdAt: "2026-12-15T10:00:00.000Z",
  },
  {
    id: "n2",
    title: "Welcome",
    body: "Hello",
    entityType: null,
    entityId: null,
    isRead: true,
    createdAt: "2026-12-14T10:00:00.000Z",
  },
];

describe("NotificationBell", () => {
  it("shows the unread badge and opens the inbox", async () => {
    render(
      <NotificationBell
        fetchNotifications={() => Promise.resolve(ITEMS)}
        subscribeLive={() => undefined}
      />,
    );
    const button = await screen.findByRole("button", { name: /Notifications, 1 unread/ });
    fireEvent.click(button);
    expect(screen.getByText(/Complaint resolved/)).toBeTruthy();
    expect(screen.getByText("Welcome")).toBeTruthy();
  });

  it("marks items read optimistically and via callback", async () => {
    const onMarkRead = vi.fn();
    render(
      <NotificationBell
        fetchNotifications={() => Promise.resolve(ITEMS)}
        subscribeLive={() => undefined}
        onMarkRead={onMarkRead}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Notifications, 1 unread/ }));
    fireEvent.click(screen.getByRole("button", { name: /Complaint resolved/ }));
    expect(onMarkRead).toHaveBeenCalledWith("n1");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Notifications, 1 unread/ })).toBeNull();
    });
  });

  it("prepends live notifications pushed through the subscription", async () => {
    let push: ((item: NotificationItem) => void) | null = null;
    render(
      <NotificationBell
        fetchNotifications={() => Promise.resolve([])}
        subscribeLive={(cb) => {
          push = cb;
        }}
      />,
    );
    await screen.findByRole("button", { name: "Notifications" });
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText(/No notifications yet/)).toBeTruthy();

    (push as ((item: NotificationItem) => void) | null)?.({
      id: "live-1",
      title: "Live hello",
      body: "Just arrived",
      entityType: null,
      entityId: null,
      isRead: false,
      createdAt: "2026-12-15T11:00:00.000Z",
    });
    await waitFor(() => {
      expect(screen.getByText(/Live hello/)).toBeTruthy();
    });
  });
});
