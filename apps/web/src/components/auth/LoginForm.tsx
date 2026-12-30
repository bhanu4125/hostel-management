"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { emailSchema } from "@hms/shared";
import { z } from "zod";

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient, ApiClientError, type AuthSession } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";

export interface LoginFormProps {
  /** Injectable for tests; defaults to the real API client. */
  onLogin?: (input: LoginInput) => Promise<AuthSession>;
  onSuccess?: (session: AuthSession) => void;
}

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@seed.local" },
  { role: "Warden", email: "warden.a@seed.local" },
  { role: "Student", email: "student01@seed.local" },
  { role: "Mess Manager", email: "mess@seed.local" },
  { role: "Caretaker", email: "caretaker1@seed.local" },
  { role: "Accountant", email: "accounts@seed.local" },
] as const;

const DEMO_PASSWORD = "SeedPass1!";

export function LoginForm({ onLogin, onSuccess }: LoginFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
  });

  async function submit(input: LoginInput): Promise<void> {
    setServerError(null);
    try {
      const session = onLogin
        ? await onLogin(input)
        : await apiClient.login(input.email, input.password);
      if ("requiresSecondFactor" in session) {
        setMfaToken(session.mfaToken);
        return;
      }
      if (!onLogin) {
        // Refresh token lives in the httpOnly cookie; keep only access client-side.
        tokenStore.setAccessToken(session.tokens.accessToken);
      }
      onSuccess?.(session);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError
          ? error.message
          : "Could not sign in. Check your connection and try again.",
      );
    }
  }

  async function submitMfa(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!mfaToken) return;
    setServerError(null);
    try {
      const session = await apiClient.verifyMfa(mfaToken, mfaCode.trim());
      tokenStore.setAccessToken(session.tokens.accessToken);
      onSuccess?.(session);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError ? error.message : "Invalid MFA code — try again.",
      );
    }
  }

  if (mfaToken) {
    return (
      <form onSubmit={submitMfa} className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">
          Two-factor authentication is enabled on your account. Enter the 6-digit code from your
          authenticator app to finish signing in.
        </p>
        <Input
          label="MFA code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={mfaCode}
          onChange={(e) => setMfaCode(e.target.value)}
          placeholder="123456"
        />
        {serverError ? (
          <p
            role="alert"
            className="rounded-sm border border-danger/30 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
          >
            {serverError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full">
          Verify and sign in
        </Button>
        <button
          type="button"
          className="text-sm font-medium text-accent hover:text-accent-strong"
          onClick={() => setMfaToken(null)}
        >
          Back to password sign-in
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={errors.email?.message}
        {...register("email")}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="current-password"
        placeholder="Your password"
        error={errors.password?.message}
        {...register("password")}
      />
      {serverError ? (
        <p
          role="alert"
          className="rounded-sm border border-danger/30 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
        >
          {serverError}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        Sign in
      </Button>
      <div className="flex items-center justify-between text-sm text-ink-muted">
        <a href="/forgot-password" className="font-medium text-accent hover:text-accent-strong">
          Forgot password?
        </a>
        <a href="/register" className="font-medium text-navy hover:underline">
          Create student account
        </a>
      </div>
      <div className="mt-2 border-t border-hairline pt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Quick Demo Login (6 RBAC Roles)
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.role}
              type="button"
              onClick={() => {
                setValue("email", account.email, { shouldValidate: true });
                setValue("password", DEMO_PASSWORD, { shouldValidate: true });
                void submit({ email: account.email, password: DEMO_PASSWORD });
              }}
              className="rounded-lg border border-hairline bg-surface-secondary px-2.5 py-1.5 text-left text-xs font-medium text-ink transition hover:border-navy hover:bg-navy hover:text-white"
            >
              {account.role}
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
