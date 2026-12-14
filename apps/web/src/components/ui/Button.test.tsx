import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("renders children, defaults to type=button and fires clicks", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save room</Button>);
    const button = screen.getByRole("button", { name: "Save room" });
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("disables interaction while loading and exposes aria-busy", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Saving…
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Saving…" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("applies variant and size treatments from the editorial tokens", () => {
    render(
      <>
        <Button variant="primary">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost" size="lg">
          Ghost
        </Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Primary" }).className).toContain("bg-accent");
    expect(screen.getByRole("button", { name: "Secondary" }).className).toContain(
      "border-hairline",
    );
    expect(screen.getByRole("button", { name: "Ghost" }).className).toContain("h-12");
  });
});
