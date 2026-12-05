"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl } from "@/lib/url";

const RESEND_COOLDOWN_SECONDS = 60;

export function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/dashboard/bookings");

  const [email, setEmail] = useState(initialEmail);
  const [isEditingEmail, setIsEditingEmail] = useState(!initialEmail);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(initialEmail ? RESEND_COOLDOWN_SECONDS : 0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    const cleanOtp = otp.replace(/\D/g, "");

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter the email address you registered with.");
      return;
    }

    if (cleanOtp.length !== 6) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    setIsVerifying(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: trimmedEmail,
        token: cleanOtp,
        type: "signup",
      });

      if (verifyError) {
        const msg = verifyError.message.toLowerCase();
        if (msg.includes("expired") || verifyError.code === "otp_expired") {
          setError("This verification code has expired. Please request a new OTP below.");
        } else {
          setError("Invalid verification code. Please check the 6-digit OTP and try again.");
        }
        return;
      }

      setStatusMessage("Email verified successfully! Redirecting to your account...");
      if (data.session) {
        router.push(nextPath);
        router.refresh();
      } else {
        router.push("/login");
      }
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleResend() {
    setError(null);
    setStatusMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address before requesting a new OTP.");
      return;
    }

    if (cooldownSeconds > 0) return;

    setIsResending(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: trimmedEmail,
        options: {
          emailRedirectTo: getAuthCallbackUrl(nextPath),
        },
      });

      if (resendError) {
        if (resendError.status === 429 || resendError.message.toLowerCase().includes("rate limit")) {
          setError("Too many OTP requests. Please wait a minute before trying again.");
          setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
        } else {
          setError(resendError.message);
        }
        return;
      }

      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setStatusMessage(`A new 6-digit verification code has been sent to ${trimmedEmail}.`);
    } finally {
      setIsResending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <BrandLogo size="lg" className="mb-2 items-start" />
        <CardTitle>Verify your email</CardTitle>
        <CardDescription>
          Enter the 6-digit OTP sent to{" "}
          <span className="font-semibold text-foreground">{email || "your email address"}</span>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isEditingEmail ? (
          <div className="space-y-2">
            <Input
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            {email.trim() && (
              <button
                type="button"
                onClick={() => setIsEditingEmail(false)}
                className="text-xs font-semibold text-foreground underline"
              >
                Done editing email
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-[6px] border border-border bg-background px-3 py-2 text-xs">
            <span className="truncate font-medium text-foreground">{email}</span>
            <button
              type="button"
              onClick={() => setIsEditingEmail(true)}
              className="shrink-0 font-semibold text-primary underline"
            >
              Change email
            </button>
          </div>
        )}

        <form onSubmit={handleVerify} noValidate className="space-y-4">
          <Input
            label="6-digit OTP"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            className="text-center text-lg font-semibold tracking-[0.35em] tabular-nums"
          />

          {error && (
            <p role="alert" className="rounded-[6px] bg-danger-container p-3 text-xs text-on-danger-container">
              {error}
            </p>
          )}

          {statusMessage && (
            <p role="status" className="rounded-[6px] bg-success-container p-3 text-xs text-on-success-container">
              {statusMessage}
            </p>
          )}

          <Button type="submit" variant="accent" className="w-full" isLoading={isVerifying}>
            Verify &amp; Continue
          </Button>
        </form>

        <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={cooldownSeconds > 0 || isResending}
            isLoading={isResending}
            onClick={handleResend}
          >
            {cooldownSeconds > 0 ? (
              <span className="tabular-nums">Resend OTP in {cooldownSeconds}s</span>
            ) : (
              "Resend OTP"
            )}
          </Button>

          <Link href="/register" className="hover:text-foreground hover:underline">
            Back to Sign Up
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
