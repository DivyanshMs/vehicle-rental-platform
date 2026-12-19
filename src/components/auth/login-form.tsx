"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { resolvePostLoginRedirect } from "@/lib/auth/guards";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const URL_ERROR_MESSAGES: Record<string, string> = {
  oauth_cancelled: "Google sign-in was cancelled. You can try again or sign in with your email.",
  oauth_failed: "Google sign-in could not be completed. Please try again.",
  auth_callback_failed: "Authentication callback failed or expired. Please sign in again.",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const urlErrorCode = searchParams.get("error");
  const initialUrlError = urlErrorCode ? URL_ERROR_MESSAGES[urlErrorCode] ?? null : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(initialUrlError);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setIsLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const trimmedEmail = email.trim();
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError || !signInData.user) {
        const msg = signInError?.message ?? "Unable to sign in.";
        if (msg.toLowerCase().includes("email not confirmed")) {
          setNeedsVerification(true);
          setError("Your email address is not verified yet. Enter your 6-digit OTP to continue.");
        } else {
          setError(msg);
        }
        return;
      }

      const [{ data: profile }, { data: provider }] = await Promise.all([
        supabase
          .from("profiles")
          .select("role")
          .eq("id", signInData.user.id)
          .maybeSingle<{ role: string }>(),
        supabase
          .from("providers")
          .select("id")
          .eq("user_id", signInData.user.id)
          .maybeSingle<{ id: string }>(),
      ]);

      const target = resolvePostLoginRedirect(profile?.role, nextParam, Boolean(provider));
      router.push(target);
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle as="h1" className="text-xl">
          Sign in to your account
        </CardTitle>
        <CardDescription>Access your bookings, provider portal, or admin console.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <GoogleAuthButton nextPath={nextParam} />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-border" />
          <span className="mx-3 shrink-0 text-xs font-medium uppercase text-muted">or</span>
          <div className="flex-grow border-t border-border" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-[13px] font-medium text-foreground">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs text-muted hover:text-foreground hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-[6px] border border-border bg-surface px-3 pr-16 text-sm text-foreground placeholder:text-outline transition-colors duration-[120ms] hover:border-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted hover:text-foreground"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="space-y-2 rounded-[6px] bg-danger-container p-3 text-xs text-on-danger-container">
              <p>{error}</p>
              {needsVerification && email.trim() && (
                <Link
                  href={`/verify-email?email=${encodeURIComponent(email.trim())}`}
                  className="inline-block font-semibold underline"
                >
                  Verify your email with OTP
                </Link>
              )}
            </div>
          )}

          <Button type="submit" className="w-full" isLoading={isLoading}>
            Log In
          </Button>
        </form>

        <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted">
          <span>New to RENT&amp;GO?</span>
          <Link href="/register" className="font-semibold text-foreground hover:underline">
            Create customer account
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
