import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { resolvePostLoginRedirect } from "@/lib/auth/guards";
import { getPageAuthContext } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Log In",
  robots: { index: false, follow: false },
};

export const instant = false;

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const ctx = await getPageAuthContext();
  if (ctx) {
    const sp = await searchParams;
    const nextParam = typeof sp.next === "string" ? sp.next : null;
    redirect(resolvePostLoginRedirect(ctx.profile.role, nextParam, Boolean(ctx.provider)));
  }

  return <LoginForm />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="text-sm text-muted">Loading login form...</div>}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
