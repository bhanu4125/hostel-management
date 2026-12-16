import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuthLayout } from "./AuthLayout";

describe("AuthLayout", () => {
  it("renders brand copy with children and the footer note", () => {
    render(
      <AuthLayout title="Welcome back" description="Sign in to continue">
        <p>Form body</p>
      </AuthLayout>,
    );
    expect(screen.getByText("Form body")).toBeTruthy();
    expect(screen.getByText("Welcome back")).toBeTruthy();
    expect(screen.getByText(/Tokens refresh automatically/)).toBeTruthy();
  });
});
