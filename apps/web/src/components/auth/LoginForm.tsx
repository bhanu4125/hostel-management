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

export function LoginForm({ onLogin, onSuccess }: LoginFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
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
      <p className="text-center text-sm text-ink-muted">
        Forgot your password?{" "}
        <a href="/forgot-password" className="font-medium text-accent hover:text-accent-strong">
          Reset it
        </a>
      </p>
    </form>
  );
}
