import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";

describe("LoadingState", () => {
  it("announces the loading label via role=status", () => {
    render(<LoadingState label="Loading complaints…" />);
    expect(screen.getByRole("status").textContent).toContain("Loading complaints…");
  });

  it("defaults the label", () => {
    render(<LoadingState />);
    expect(screen.getByRole("status").textContent).toContain("Loading…");
  });
});

describe("ErrorState", () => {
  it("renders an alert with the message and wires Retry", () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Could not load allocations." onRetry={onRetry} />);
    expect(screen.getByRole("alert").textContent).toContain("Could not load allocations.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("omits the retry button when no handler is given", () => {
    render(<ErrorState message="Boom" />);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
});

describe("EmptyState", () => {
  it("renders title, description and actions", () => {
    render(
      <EmptyState title="No complaints yet" description="When something breaks, it shows up here.">
        <button type="button">File one</button>
      </EmptyState>,
    );
    expect(screen.getByText("No complaints yet")).toBeTruthy();
    expect(screen.getByText(/shows up here/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "File one" })).toBeTruthy();
  });
});
