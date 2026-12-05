"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl } from "@/lib/url";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterForm({ nextPath = "/dashboard/bookings" }: { nextPath?: string }) {
  const router = useRouter();
  const safeNext = sanitizeRedirectPath(nextPath, "/dashboard/bookings");
  const isProviderIntent = safeNext === "/become-a-provider" || safeNext.startsWith("/provider/");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("Password must be at least 8 characters and include both a letter and a number.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Password and confirmation do not match.");
      return;
    }

    if (!termsAccepted) {
      setError("Please accept the Terms & Conditions to create your account.");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: { full_name: trimmedName },
          emailRedirectTo: getAuthCallbackUrl(safeNext),
        },
      });

      if (signUpError) {
        if (signUpError.message.toLowerCase().includes("already registered")) {
          setError("An account with this email already exists. Please log in instead.");
        } else {
          setError(signUpError.message);
        }
        return;
      }

      // Supabase returns empty identities array for duplicate emails when Confirm Email is enabled
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError("An account with this email already exists. Please log in instead.");
        return;
      }

      if (data.session) {
        router.push(safeNext);
        router.refresh();
        return;
      }

      router.push(
        `/verify-email?email=${encodeURIComponent(trimmedEmail)}&next=${encodeURIComponent(safeNext)}`
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <BrandLogo size="lg" className="mb-2 items-start" />
        <CardTitle>
          {isProviderIntent ? "Create a provider account" : "Create a customer account"}
        </CardTitle>
        <CardDescription>
          {isProviderIntent
            ? "Verify your email, then complete your rental shop application."
            : "Search nearby shops and manage your vehicle bookings."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <GoogleAuthButton nextPath={safeNext} label="Continue with Google" />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-border" />
          <span className="mx-3 shrink-0 text-xs font-medium uppercase text-muted">or</span>
          <div className="flex-grow border-t border-border" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Full Name"
            type="text"
            required
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alex Rivera"
          />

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
            <label htmlFor="register-password" className="text-[13px] font-medium text-foreground">
              Password
            </label>
            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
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
            <p className="text-xs text-muted">Minimum 8 characters with letters and numbers.</p>
          </div>

          <Input
            label="Confirm Password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-muted">
            <input
              id="register-terms"
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded-[4px] border-border text-primary focus:ring-primary"
            />
            <span>
              I agree to the RENT&amp;GO Terms of Service and Privacy Policy.
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-[6px] bg-danger-container p-3 text-xs text-on-danger-container">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" isLoading={isLoading}>
            Sign Up
          </Button>
        </form>

        <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted">
          <Link href="/login" className="hover:text-foreground hover:underline">
            Already have an account? Log in
          </Link>
          <Link href="/become-a-provider" className="hover:text-foreground hover:underline">
            Register as Provider
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
