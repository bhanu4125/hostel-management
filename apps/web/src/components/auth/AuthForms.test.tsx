import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { ResetPasswordForm } from "./ResetPasswordForm";

describe("ForgotPasswordForm", () => {
  it("validates the email then shows the neutral confirmation", async () => {
    const onSubmitRequest = vi.fn(async () => ({}));
    render(<ForgotPasswordForm onSubmitRequest={onSubmitRequest} />);

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "nope" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await waitFor(() => {
      expect(screen.getByText("Enter a valid email address")).toBeTruthy();
    });
    expect(onSubmitRequest).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "If an account exists for that email",
      );
    });
    expect(onSubmitRequest).toHaveBeenCalledWith({
      email: "asha@example.com",
    });
  });
});

describe("ResetPasswordForm", () => {
  it("explains a missing token instead of rendering the form", () => {
    render(<ResetPasswordForm token={null} onReset={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("missing its token");
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("rejects mismatched confirmation and weak passwords", async () => {
    render(<ResetPasswordForm token="reset-token" onReset={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "weak" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "different1!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));
    await waitFor(() => {
      expect(screen.getByText("Passwords do not match")).toBeTruthy();
      expect(screen.getByText("Password must be at least 10 characters")).toBeTruthy();
    });
  });

  it("submits a compliant password with the token and confirms success", async () => {
    const onReset = vi.fn(async () => ({}));
    const onSuccess = vi.fn();
    render(<ResetPasswordForm token="reset-token" onReset={onReset} onSuccess={onSuccess} />);
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "Str0ng!Pass99" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "Str0ng!Pass99" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set new password" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Password updated");
    });
    expect(onReset).toHaveBeenCalledWith("reset-token", "Str0ng!Pass99");
    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
