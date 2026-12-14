import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("renders nothing while closed", () => {
    render(
      <Modal open={false} onClose={() => {}} title="Approve gate pass">
        Hidden
      </Modal>,
    );
    expect(screen.queryByText("Hidden")).toBeNull();
  });

  it("renders an accessible dialog with title and description when open", () => {
    render(
      <Modal open onClose={() => {}} title="Approve gate pass" description="Asha Rao · exits 18:00">
        <p>Destination: city centre</p>
      </Modal>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("heading", { name: "Approve gate pass" })).toBeTruthy();
    expect(screen.getByText("Destination: city centre")).toBeTruthy();
  });

  it("closes on Escape, backdrop click and the close button — but not panel clicks", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Approve gate pass">
        <p>Body</p>
      </Modal>,
    );
    fireEvent.click(screen.getByText("Body"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Backdrop click: the dialog's parent element.
    const dialog = screen.getByRole("dialog");
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
