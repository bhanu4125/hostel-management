import { AuthLayout } from "@/components/auth/AuthLayout";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Forgot password"
      description="Enter your account email and we will send a single-use reset link."
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
