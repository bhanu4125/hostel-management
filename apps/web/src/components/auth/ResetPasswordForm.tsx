"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { passwordSchema } from "@hms/shared";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient, ApiClientError } from "@/lib/api-client";

const resetSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
type ResetInput = z.infer<typeof resetSchema>;

export interface ResetPasswordFormProps {
  token: string | null;
  onReset?: (token: string, password: string) => Promise<unknown>;
  onSuccess?: () => void;
}

export function ResetPasswordForm({ token, onReset, onSuccess }: ResetPasswordFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetInput>({
    resolver: zodResolver(resetSchema),
    mode: "onBlur",
  });

  if (!token) {
    return (
      <p role="alert" className="text-sm font-medium text-danger">
        This reset link is missing its token.{" "}
        <a href="/forgot-password" className="text-accent hover:text-accent-strong">
          Request a new one
        </a>
        .
      </p>
    );
  }

  async function submit(input: ResetInput): Promise<void> {
    setServerError(null);
    try {
      if (onReset) {
        await onReset(token as string, input.password);
      } else {
        await apiClient.post("/auth/reset-password", {
          token,
          password: input.password,
        });
      }
      setDone(true);
      onSuccess?.();
    } catch (error) {
      setServerError(
        error instanceof ApiClientError
          ? error.message
          : "Could not reset your password. Please try again.",
      );
    }
  }

  if (done) {
    return (
      <p
        role="status"
        className="rounded-sm border border-success/30 bg-success/10 px-4 py-3 text-sm text-ink"
      >
        Password updated.{" "}
        <a href="/login" className="font-medium text-accent hover:text-accent-strong">
          Sign in with your new password
        </a>
        .
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters with upper, lower, digit and symbol."
        error={errors.password?.message}
        {...register("password")}
      />
      <Input
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />
      {serverError ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
        Set new password
      </Button>
    </form>
  );
}
