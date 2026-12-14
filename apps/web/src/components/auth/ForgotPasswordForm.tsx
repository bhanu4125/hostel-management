"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { emailSchema } from "@hms/shared";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient } from "@/lib/api-client";

const forgotSchema = z.object({ email: emailSchema });
type ForgotInput = z.infer<typeof forgotSchema>;

export interface ForgotPasswordFormProps {
  onSubmitRequest?: (input: ForgotInput) => Promise<unknown>;
}

export function ForgotPasswordForm({ onSubmitRequest }: ForgotPasswordFormProps) {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotInput>({
    resolver: zodResolver(forgotSchema),
    mode: "onBlur",
  });

  async function submit(input: ForgotInput): Promise<void> {
    setServerError(null);
    try {
      if (onSubmitRequest) {
        await onSubmitRequest(input);
      } else {
        await apiClient.post("/auth/forgot-password", input);
      }
      // Same confirmation regardless of account existence (no enumeration).
      setSent(true);
    } catch {
      setServerError("Could not send the reset email. Please try again.");
    }
  }

  if (sent) {
    return (
      <p
        role="status"
        className="rounded-sm border border-success/30 bg-success/10 px-4 py-3 text-sm text-ink"
      >
        If an account exists for that email, a reset link is on its way. Check your inbox (and spam
        folder) — the link expires soon.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        hint="We will email you a single-use reset link."
        error={errors.email?.message}
        {...register("email")}
      />
      {serverError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        Send reset link
      </Button>
      <p className="text-center text-sm text-ink-muted">
        <a href="/login" className="font-medium text-accent hover:text-accent-strong">
          Back to sign in
        </a>
      </p>
    </form>
  );
}
