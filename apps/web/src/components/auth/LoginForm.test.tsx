import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiClientError, type AuthSession } from "@/lib/api-client";
import { LoginForm } from "./LoginForm";

const SESSION: AuthSession = {
  user: {
    id: "u1",
    email: "asha@example.com",
    fullName: "Asha Rao",
    phone: null,
    role: "STUDENT",
  },
  tokens: {
    accessToken: "a",
    refreshToken: "r",
    expiresIn: 900,
    tokenType: "Bearer",
  },
};

function fillLogin(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
}

describe("LoginForm", () => {
  it("shows field errors for invalid email and missing password", async () => {
    render(<LoginForm onLogin={vi.fn()} />);
    fillLogin("not-an-email", "");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByText("Enter a valid email address")).toBeTruthy();
      expect(screen.getByText("Password is required")).toBeTruthy();
    });
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
  });

  it("submits valid credentials and calls onSuccess with the session", async () => {
    const onLogin = vi.fn(async () => SESSION);
    const onSuccess = vi.fn();
    render(<LoginForm onLogin={onLogin} onSuccess={onSuccess} />);
    fillLogin("asha@example.com", "Str0ng!Pass99");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(SESSION));
    expect(onLogin).toHaveBeenCalledWith({
      email: "asha@example.com",
      password: "Str0ng!Pass99",
    });
  });

  it("surfaces API rejection messages as an alert", async () => {
    const onLogin = vi.fn(async () => {
      throw new ApiClientError(401, "UNAUTHORIZED", "Invalid email or password");
    });
    render(<LoginForm onLogin={onLogin} />);
    fillLogin("asha@example.com", "Wr0ng!Pass99");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe("Invalid email or password");
    });
  });

  it("logs in with seeded credentials when clicking a Quick Demo Login role", async () => {
    const onLogin = vi.fn(async () => SESSION);
    const onSuccess = vi.fn();
    render(<LoginForm onLogin={onLogin} onSuccess={onSuccess} />);
    fireEvent.click(screen.getByRole("button", { name: "Warden" }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(SESSION));
    expect(onLogin).toHaveBeenCalledWith({
      email: "warden.a@seed.local",
      password: "SeedPass1!",
    });
  });
});
