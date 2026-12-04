import { Suspense } from "react";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="text-sm text-muted">Loading verification form...</div>}>
        <VerifyEmailForm />
      </Suspense>
    </div>
  );
}
