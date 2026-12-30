import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

describe("HomePage", () => {
  it("renders the institutional announcement bar, hero headline, and 5 feature cards", () => {
    render(<HomePage />);

    expect(screen.getByText(/Explore Campus Portal/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Hostel Management" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "REQUEST A DEMO" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "LIVE PORTAL" })).toBeTruthy();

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

  it("toggles the floating support helpdesk popover", () => {
    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Open support helpdesk" }));
    expect(screen.getByRole("dialog", { name: "Campus Portal Support" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Campus Portal Support" })).toBeNull();
  });
});
