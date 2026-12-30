"use client";

import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { RegisterForm } from "@/components/auth/RegisterForm";

export default function RegisterPage() {
  const router = useRouter();
  return (
    <AuthLayout
      title="Create student account"
      description="Register with your institutional email to access room allotments, gate passes, mess opt-outs, and fee ledgers."
    >
      <RegisterForm onSuccess={() => router.push("/dashboard")} />
    </AuthLayout>
  );
}
