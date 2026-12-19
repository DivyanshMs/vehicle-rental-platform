import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";
import { getDefaultPortalForRole, sanitizeRedirectPath } from "@/lib/auth/guards";
import { getPageAuthContext } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Create Account",
  robots: { index: false, follow: false },
};

export const instant = false;

async function RegisterContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; role?: string }>;
}) {
  const ctx = await getPageAuthContext();
  if (ctx) {
    redirect(getDefaultPortalForRole(ctx.profile.role));
  }

  const params = await searchParams;
  const requestedNext =
    params.next ?? (params.role === "provider" ? "/become-a-provider" : "/dashboard/bookings");
  const safeNext = sanitizeRedirectPath(requestedNext, "/dashboard/bookings");

  return <RegisterForm nextPath={safeNext} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; role?: string }>;
}) {
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="text-sm text-muted">Loading registration form...</div>}>
        <RegisterContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
