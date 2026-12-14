"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  return <ResetPasswordForm token={searchParams.get("token")} />;
}

export default function ResetPasswordPage() {
  return (
    <AuthLayout title="Reset password" description="Choose a new password for your hostel account.">
      <Suspense fallback={<p className="text-sm text-ink-muted">Loading…</p>}>
        <ResetPasswordContent />
      </Suspense>
    </AuthLayout>
  );
}
