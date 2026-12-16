import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NoticeBoard, type NoticeBoardProps } from "./NoticeBoard";
import type { NoticeView } from "./notice-types";

const PINNED: NoticeView = {
  id: "n1",
  title: "Water maintenance",
  body: "No water Sunday 9am–12pm",
  audience: "ALL",
  blockId: null,
  floorId: null,
  isPinned: true,
  expiresAt: null,
  publishedById: "w1",
  createdAt: "2026-12-15T08:00:00.000Z",
};

function renderBoard(overrides: Partial<NoticeBoardProps> = {}) {
  const props: NoticeBoardProps = {
    notices: [PINNED],
    blocks: [{ id: "block-1", label: "Rosewood A" }],
    floors: [{ id: "floor-1", label: "Rosewood A — Floor 1" }],
    canPublish: true,
    onCreate: vi.fn(),
    onTogglePin: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  render(<NoticeBoard {...props} />);
  return props;
}

describe("NoticeBoard", () => {
  it("renders pinned notices with audience badges", () => {
    renderBoard();
    expect(screen.getByText(/Pinned/)).toBeTruthy();
    expect(screen.getByText("Water maintenance")).toBeTruthy();
    expect(screen.getAllByText(/All hostel/).length).toBeGreaterThan(0);
  });

  it("publishes a floor-targeted pinned notice", async () => {
    const props = renderBoard();
    fireEvent.change(screen.getByLabelText("Audience"), { target: { value: "FLOOR" } });
    fireEvent.change(screen.getByLabelText("Floor"), { target: { value: "floor-1" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Drill at 7pm" } });
    fireEvent.change(screen.getByLabelText("Announcement"), {
      target: { value: "Fire drill tonight" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Pin to top/ }));
    fireEvent.click(screen.getByRole("button", { name: "Publish notice" }));
    await waitFor(() => {
      expect(props.onCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          audience: "FLOOR",
          floorId: "floor-1",
          title: "Drill at 7pm",
          isPinned: true,
        }),
      );
    });
  });

  it("validates publish input and supports pin/delete for publishers", async () => {
    const props = renderBoard();
    fireEvent.click(screen.getByRole("button", { name: "Publish notice" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("short title");
    });

    fireEvent.click(screen.getByRole("button", { name: "Unpin" }));
    expect(props.onTogglePin).toHaveBeenCalledWith(PINNED);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(props.onDelete).toHaveBeenCalledWith(PINNED);
  });

  it("hides publish controls from students and shows the empty feed", () => {
    renderBoard({ canPublish: false, notices: [] });
    expect(screen.queryByRole("button", { name: "Publish notice" })).toBeNull();
    expect(screen.getByText(/No notices for you right now/)).toBeTruthy();
  });
});
