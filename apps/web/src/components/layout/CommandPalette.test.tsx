import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette";

const ITEMS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Complaints", href: "/dashboard/complaints" },
  { label: "Gallery", href: "/dashboard/gallery" },
];

describe("CommandPalette", () => {
  it("opens with the trigger, filters items, and navigates on Enter", () => {
    const onNavigate = vi.fn();
    render(<CommandPalette items={ITEMS} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole("button", { name: /Search/ }));
    const input = screen.getByLabelText("Search commands");
    fireEvent.change(input, { target: { value: "comp" } });
    expect(screen.getByText("Complaints")).toBeTruthy();
    expect(screen.queryByText("Gallery")).toBeNull();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith("/dashboard/complaints");
    expect(screen.queryByLabelText("Search commands")).toBeNull();
  });

  it("opens with Cmd+K, supports arrow navigation, and closes on Escape", () => {
    const onNavigate = vi.fn();
    render(<CommandPalette items={ITEMS} onNavigate={onNavigate} />);

    fireEvent.keyDown(document, { key: "k", metaKey: true });
    const input = screen.getByLabelText("Search commands");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith("/dashboard/complaints");

    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(screen.getByLabelText("Search commands")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByLabelText("Search commands")).toBeNull();
  });

  it("shows an empty state when nothing matches", () => {
    render(<CommandPalette items={ITEMS} onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Search/ }));
    fireEvent.change(screen.getByLabelText("Search commands"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText("No matching sections.")).toBeTruthy();
  });
});
