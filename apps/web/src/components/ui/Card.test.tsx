import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./Card";

describe("Card", () => {
  it("composes header, title, description and content", () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Mess this week</CardTitle>
          <CardDescription>Menus feed the monthly rebate.</CardDescription>
        </CardHeader>
        <CardContent>Menu published</CardContent>
      </Card>,
    );
    expect(screen.getByRole("heading", { name: "Mess this week" })).toBeTruthy();
    expect(screen.getByText("Menus feed the monthly rebate.")).toBeTruthy();
    expect(screen.getByText("Menu published")).toBeTruthy();
  });
});
