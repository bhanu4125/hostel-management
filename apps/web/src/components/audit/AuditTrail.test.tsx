import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuditTrail, type AuditTrailProps } from "./AuditTrail";
import type { AuditEntryView } from "./audit-types";

const ENTRY: AuditEntryView = {
  id: "audit-1",
  actorId: "admin-1",
  action: "UPDATE",
  entity: "Complaint",
  entityId: "c-1",
  ipAddress: "127.0.0.1",
  createdAt: "2026-12-15T10:00:00.000Z",
  actorLabel: "Root Admin (admin@example.com)",
  metadata: {
    method: "PATCH",
    path: "/api/v1/complaints/c-1",
    diff: {
      changedKeys: ["priority"],
      before: { priority: "LOW", title: "Leak" },
      after: { priority: "HIGH", title: "Leak" },
    },
  },
};

function renderTrail(overrides: Partial<AuditTrailProps> = {}) {
  const props: AuditTrailProps = {
    entries: [ENTRY],
    filters: { entity: "", entityId: "", actorId: "", action: "", from: "", to: "" },
    page: 1,
    hasNextPage: true,
    onFiltersChange: vi.fn(),
    onPageChange: vi.fn(),
    ...overrides,
  };
  render(<AuditTrail {...props} />);
  return props;
}

describe("AuditTrail", () => {
  it("renders entries with actor labels and actions", () => {
    renderTrail();
    expect(screen.getByText("Complaint")).toBeTruthy();
    expect(screen.getByText("Root Admin (admin@example.com)")).toBeTruthy();
    expect(screen.getAllByText("UPDATE").length).toBeGreaterThan(0);
  });

  it("opens the diff drawer showing before/after for changed keys", async () => {
    renderTrail();
    fireEvent.click(screen.getByRole("button", { name: "View diff" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("priority")).toBeTruthy();
    expect(within(dialog).getByText("LOW")).toBeTruthy();
    expect(within(dialog).getByText("HIGH")).toBeTruthy();
    expect(within(dialog).getByText(/changed/)).toBeTruthy();
    expect(within(dialog).getAllByText("Leak").length).toBeGreaterThan(0);
  });

  it("falls back to raw metadata when there is no diff", async () => {
    const plain: AuditEntryView = {
      ...ENTRY,
      id: "audit-2",
      metadata: { studentId: "stu-1", toStatus: "APPROVED" },
    };
    renderTrail({ entries: [plain] });
    fireEvent.click(screen.getByRole("button", { name: "View diff" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/"toStatus": "APPROVED"/)).toBeTruthy();
  });

  it("forwards filter edits and pagination", async () => {
    const props = renderTrail();
    fireEvent.change(screen.getByLabelText("Entity"), { target: { value: "Complaint" } });
    expect(props.onFiltersChange).toHaveBeenCalledWith(
      expect.objectContaining({ entity: "Complaint" }),
    );
    fireEvent.change(screen.getByLabelText("Action"), { target: { value: "DELETE" } });
    expect(props.onFiltersChange).toHaveBeenCalledWith(
      expect.objectContaining({ action: "DELETE" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
    // Previous disabled on page 1.
    expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("shows the empty state when nothing matches", () => {
    renderTrail({ entries: [], hasNextPage: false });
    expect(screen.getByText(/No audit entries match/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
