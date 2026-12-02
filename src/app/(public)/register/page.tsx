import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";
import { getDefaultPortalForRole } from "@/lib/auth/guards";
import { getPageAuthContext } from "@/lib/auth/session";

export const instant = false;

async function RegisterContent() {
  const ctx = await getPageAuthContext();
  if (ctx) {
    redirect(getDefaultPortalForRole(ctx.profile.role));
  }

  return <RegisterForm />;
}

export default function RegisterPage() {
  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="text-sm text-muted">Loading registration form...</div>}>
        <RegisterContent />
      </Suspense>
    </div>
  );
}
