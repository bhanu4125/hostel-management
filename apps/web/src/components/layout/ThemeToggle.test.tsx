import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  afterEach(() => {
    document.documentElement.classList.remove("dark");
  });

  it("starts in light mode and toggles dark on/off with persistence", async () => {
    render(<ThemeToggle />);
    const button = await screen.findByRole("button", { name: "Switch to dark mode" });

    fireEvent.click(button);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("hms-theme")).toBe("dark");

    const lightButton = await screen.findByRole("button", { name: "Switch to light mode" });
    expect(lightButton.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(lightButton);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem("hms-theme")).toBe("light");
  });

  it("respects a stored dark preference on mount", async () => {
    window.localStorage.setItem("hms-theme", "dark");
    render(<ThemeToggle />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
    });
  });
});
