import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./Input";

describe("Input", () => {
  it("associates the label, hint and value with the field", () => {
    render(<Input label="Email" hint="We never share it." placeholder="you@example.com" />);
    const input = screen.getByLabelText("Email");
    expect((input as HTMLInputElement).placeholder).toBe("you@example.com");
    expect(input.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByText("We never share it.")).toBeTruthy();
  });

  it("wires errors via aria-invalid, aria-describedby and an alert", () => {
    render(<Input label="Email" error="Enter a valid email address" />);
    const input = screen.getByLabelText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Enter a valid email address");
    expect(input.getAttribute("aria-describedby")).toContain(alert.id);
  });

  it("honours a caller-provided id", () => {
    render(<Input id="room-number" label="Room" />);
    expect(screen.getByLabelText("Room").id).toBe("room-number");
  });
});
