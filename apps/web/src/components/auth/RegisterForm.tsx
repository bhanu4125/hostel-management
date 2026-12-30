"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { displayNameSchema, emailSchema, passwordSchema, phoneSchema } from "@hms/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient, ApiClientError, type AuthSession } from "@/lib/api-client";
import { tokenStore } from "@/lib/token-store";

export const registerFormSchema = z.object({
  fullName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema.optional().or(z.literal("")),
});
export type RegisterFormInput = z.infer<typeof registerFormSchema>;

export interface RegisterFormProps {
  onRegister?: (input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<AuthSession>;
  onSuccess?: (session: AuthSession) => void;
}

export function RegisterForm({ onRegister, onSuccess }: RegisterFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput>({
    resolver: zodResolver(registerFormSchema),
    mode: "onBlur",
  });

  async function submit(input: RegisterFormInput): Promise<void> {
    setServerError(null);
    const payload = {
      fullName: input.fullName,
      email: input.email,
      password: input.password,
      ...(input.phone ? { phone: input.phone } : {}),
    };
    try {
      const session = onRegister
        ? await onRegister(payload)
        : await apiClient.register(payload);
      if (!onRegister) {
        tokenStore.setAccessToken(session.tokens.accessToken);
      }
      onSuccess?.(session);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError
          ? error.message
          : "Could not create account. Check your connection and try again.",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Full name"
        autoComplete="name"
        placeholder="Aarav Sharma"
        error={errors.fullName?.message}
        {...register("fullName")}
      />
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="student@university.edu"
        error={errors.email?.message}
        {...register("email")}
      />
      <Input
        label="Phone (optional)"
        type="tel"
        autoComplete="tel"
        placeholder="+91 98765-43210"
        error={errors.phone?.message}
        {...register("phone")}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 10 chars, upper/lower/digit/symbol"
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
        Create account
      </Button>
      <p className="text-center text-sm text-ink-muted">
        Already have an account?{" "}
        <a href="/login" className="font-medium text-accent hover:text-accent-strong">
          Sign in
        </a>
      </p>
    </form>
  );
}
