import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiClientError, type AuthSession } from "@/lib/api-client";
import { RegisterForm } from "./RegisterForm";

const MOCK_SESSION: AuthSession = {
  user: {
    id: "u1",
    email: "aarav@seed.local",
    fullName: "Aarav Sharma",
    phone: null,
    role: "STUDENT",
  },
  tokens: {
    accessToken: "access-1",
    refreshToken: "refresh-1",
    expiresIn: 900,
    tokenType: "Bearer",
  },
};

describe("RegisterForm", () => {
  it("submits valid student registration fields", async () => {
    const onRegister = vi.fn().mockResolvedValue(MOCK_SESSION);
    const onSuccess = vi.fn();
    render(<RegisterForm onRegister={onRegister} onSuccess={onSuccess} />);

    fireEvent.input(screen.getByLabelText("Full name"), { target: { value: "Aarav Sharma" } });
    fireEvent.input(screen.getByLabelText("Email"), { target: { value: "aarav@seed.local" } });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "StrongPass1!" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(onRegister).toHaveBeenCalledWith({
        fullName: "Aarav Sharma",
        email: "aarav@seed.local",
        password: "StrongPass1!",
      });
      expect(onSuccess).toHaveBeenCalledWith(MOCK_SESSION);
    });
  });

  it("surfaces API conflict errors when email already exists", async () => {
    const onRegister = vi
      .fn()
      .mockRejectedValue(new ApiClientError(409, "CONFLICT", "An account with this email already exists"));
    render(<RegisterForm onRegister={onRegister} />);

    fireEvent.input(screen.getByLabelText("Full name"), { target: { value: "Aarav Sharma" } });
    fireEvent.input(screen.getByLabelText("Email"), { target: { value: "aarav@seed.local" } });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "StrongPass1!" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("already exists");
    });
  });
});
