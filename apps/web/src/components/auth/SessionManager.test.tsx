import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SessionManager, type SessionView } from "./SessionManager";

const SESSIONS: SessionView[] = [
  {
    id: "s1",
    createdAt: "2026-12-15T10:00:00.000Z",
    expiresAt: "2027-01-14T10:00:00.000Z",
    ipAddress: "127.0.0.1",
    userAgent: "Chrome/120",
    isCurrent: true,
  },
  {
    id: "s2",
    createdAt: "2026-12-14T10:00:00.000Z",
    expiresAt: "2027-01-13T10:00:00.000Z",
    ipAddress: "10.0.0.2",
    userAgent: "Firefox/121",
    isCurrent: false,
  },
];

describe("SessionManager", () => {
  it("renders sessions with the current badge and revokes on click", () => {
    const onRevoke = vi.fn();
    render(<SessionManager sessions={SESSIONS} onRevoke={onRevoke} />);
    expect(screen.getByText("Chrome/120")).toBeTruthy();
    expect(screen.getByText("Current session")).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Revoke" })[1] as HTMLElement);
    expect(onRevoke).toHaveBeenCalledWith(SESSIONS[1]);
  });

  it("shows the empty state", () => {
    render(<SessionManager sessions={[]} onRevoke={vi.fn()} />);
    expect(screen.getByText(/No active sessions/)).toBeTruthy();
  });
});
