"use client";

import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  const router = useRouter();
  return (
    <AuthLayout
      title="Sign in"
      description="Welcome back to the hostel office. Use the email and password from your account."
    >
      <LoginForm onSuccess={() => router.push("/dashboard")} />
    </AuthLayout>
  );
}
