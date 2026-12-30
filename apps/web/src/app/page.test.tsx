import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

describe("HomePage", () => {
  it("renders minimal hero, auth links, and 5 core modules", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { name: "Hostel Management" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Portal Login" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Create account" }).length).toBeGreaterThanOrEqual(1);

    const features = [
      "Manage Hostel Master Data",
      "Manage Allotments & Check-Outs",
      "Hostel Attendance & Leave Management",
      "Hostel Service Automation",
      "Hostel Fee Management",
    ];
    for (const title of features) {
      expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    }
  });
});
