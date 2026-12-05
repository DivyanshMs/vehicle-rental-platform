"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { DocumentUploader } from "@/components/provider/document-uploader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl } from "@/lib/url";

const WIZARD_STEPS = [
  { id: 1, label: "Introduction" },
  { id: 2, label: "Account & Contact" },
  { id: 3, label: "Business Details" },
  { id: 4, label: "Documents & Submit" },
] as const;

export default function BecomeProviderPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [existingStatus, setExistingStatus] = useState<string | null>(null);
  const [step, setStep] = useState<number>(1);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [businessName, setBusinessName] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [taxId, setTaxId] = useState("");
  const [documentPaths, setDocumentPaths] = useState<string[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabase.auth.getUser().then(async ({ data }) => {
      const authed = Boolean(data.user);
      setIsAuthenticated(authed);
      if (authed) {
        const res = await fetch("/api/provider/application");
        if (res.ok) {
          const payload = (await res.json()) as {
            provider?: { verification_status?: string } | null;
          };
          if (payload.provider?.verification_status) {
            setExistingStatus(payload.provider.verification_status);
          }
        }
      }
    });
  }, []);

  async function handleStep2SignUpAndContinue() {
    setError(null);
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2 || !trimmedEmail.includes("@") || password.length < 8) {
      setError("Please enter your full name, account email, and a password (min 8 chars).");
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
          emailRedirectTo: getAuthCallbackUrl("/become-a-provider"),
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

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError("An account with this email already exists. Please log in instead.");
        return;
      }

      if (!data.session) {
        router.push(
          `/verify-email?email=${encodeURIComponent(trimmedEmail)}&next=${encodeURIComponent("/become-a-provider")}`
        );
        return;
      }

      setIsAuthenticated(true);
      setStep(3);
    } finally {
      setIsLoading(false);
    }
  }

  function handleNextStep(targetStep: number) {
    setError(null);
    if (step === 2 && isAuthenticated === false) {
      if (!fullName.trim() || !email.trim() || password.length < 8) {
        setError("Please enter your full name, account email, and a password (min 8 chars).");
        return;
      }
    }
    if (step === 3 && targetStep > 3) {
      if (!businessName.trim() || !businessEmail.trim() || !businessPhone.trim()) {
        setError("Please fill in your business name, business email, and business phone.");
        return;
      }
    }
    setStep(targetStep);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setIsLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();

      if (!isAuthenticated) {
        const trimmedEmail = email.trim().toLowerCase();
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: getAuthCallbackUrl("/become-a-provider"),
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (!data.session) {
          router.push(
            `/verify-email?email=${encodeURIComponent(trimmedEmail)}&next=${encodeURIComponent("/become-a-provider")}`
          );
          return;
        }
      }

      const response = await fetch("/api/provider/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName,
          business_email: businessEmail,
          business_phone: businessPhone,
          registration_number: registrationNumber,
          tax_id: taxId,
          document_paths: documentPaths,
        }),
      });

      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message ?? "Failed to submit provider application.");
        return;
      }

      router.push("/provider/application");
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-6 lg:py-10">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Step Indicator Rail (4 cols on desktop) */}
        <aside className="rounded-lg border border-border bg-surface p-5 lg:col-span-4">
          <h2 className="mb-4 text-[13px] font-medium text-muted">Application steps</h2>
          <ol className="flex flex-col gap-1" aria-label="Application progress">
            {WIZARD_STEPS.map((item) => {
              const isActive = step === item.id;
              const isCompleted = step > item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNextStep(item.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-[6px] px-3 py-2.5 text-left text-[13px] font-medium transition-colors duration-[120ms]",
                      isActive
                        ? "bg-surface-low text-foreground"
                        : "text-muted hover:bg-surface-low hover:text-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-xs font-semibold tabular-nums",
                        isActive
                          ? "bg-accent text-on-accent"
                          : isCompleted
                            ? "bg-primary text-primary-foreground"
                            : "border border-border text-muted"
                      )}
                    >
                      {item.id}
                    </span>
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-5 border-t border-border pt-4 text-xs text-muted">
            Already submitted an application?{" "}
            <Link href="/provider/application" className="font-medium text-foreground underline">
              Check status
            </Link>
          </div>
        </aside>

        {/* Right Active Step Form Container (8 cols on desktop) */}
        <section className="rounded-lg border border-border bg-surface p-6 sm:p-8 lg:col-span-8">
          {existingStatus === "pending" && (
            <div className="mb-6 rounded-[6px] border border-warning/30 bg-warning-container p-4 text-sm text-on-warning-container">
              <p className="font-semibold">Provider Application Under Review</p>
              <p className="mt-1 text-xs">
                You have already submitted a provider application. Track its status on your{" "}
                <Link href="/provider/application" className="font-semibold underline">
                  Provider Application page
                </Link>
                .
              </p>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-6">
            {step === 1 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <Badge variant="accent">Provider onboarding</Badge>
                  <h1 className="text-2xl font-semibold tracking-[-0.3px] text-foreground sm:text-[32px] sm:leading-[38px]">
                    List your rental shop on RENT&amp;GO
                  </h1>
                  <p className="text-sm text-muted">
                    Connect your local fleet with customers nearby. All new provider applications
                    start in pending verification status and require administrator approval before
                    shops go live.
                  </p>
                </div>

                <div className="space-y-2 rounded-[6px] border border-border bg-background p-4 text-xs text-muted">
                  <p className="font-semibold text-foreground">Basic requirements:</p>
                  <p>• Registered local vehicle rental business</p>
                  <p>• Business registration or tax identification details</p>
                  <p>• Private verification documents for admin review</p>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => handleNextStep(isAuthenticated ? 3 : 2)}
                  >
                    Start application
                  </Button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-semibold tracking-[-0.2px] text-foreground sm:text-2xl">
                    Account &amp; owner credentials
                  </h1>
                  <p className="mt-1 text-sm text-muted">
                    {isAuthenticated
                      ? "You are signed in. Your provider application will be linked to your current account."
                      : "Create your login credentials to manage your provider portal."}
                  </p>
                </div>

                {isAuthenticated === false ? (
                  <div className="space-y-4">
                    <GoogleAuthButton
                      nextPath="/become-a-provider"
                      label="Continue with Google"
                    />
                    <div className="relative flex items-center py-1">
                      <div className="flex-grow border-t border-border" />
                      <span className="mx-3 shrink-0 text-xs font-medium uppercase text-muted">
                        or sign up with email
                      </span>
                      <div className="flex-grow border-t border-border" />
                    </div>
                    <Input
                      label="Full Name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                    />
                    <Input
                      label="Account Email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@cityrentals.com"
                    />
                    <Input
                      label="Password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      helperText="Minimum 8 characters."
                    />
                    <p className="text-xs text-muted">
                      Already have an account?{" "}
                      <Link
                        href="/login?next=/become-a-provider"
                        className="font-medium text-foreground underline"
                      >
                        Log in
                      </Link>
                    </p>
                  </div>
                ) : (
                  <div className="rounded-[6px] border border-border bg-background p-4 text-sm text-foreground">
                    Signed in and ready to proceed to business details.
                  </div>
                )}

                <div className="flex justify-between gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  {isAuthenticated === false ? (
                    <Button
                      type="button"
                      variant="primary"
                      isLoading={isLoading}
                      onClick={handleStep2SignUpAndContinue}
                    >
                      Create Account &amp; Verify Email
                    </Button>
                  ) : (
                    <Button type="button" variant="primary" onClick={() => handleNextStep(3)}>
                      Continue
                    </Button>
                  )}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-semibold tracking-[-0.2px] text-foreground sm:text-2xl">
                    Business information
                  </h1>
                  <p className="mt-1 text-sm text-muted">
                    Provide your official rental business details for verification.
                  </p>
                </div>

                <div className="space-y-4">
                  <Input
                    label="Business Name"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Metro City Rentals"
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Business Email"
                      type="email"
                      required
                      value={businessEmail}
                      onChange={(e) => setBusinessEmail(e.target.value)}
                      placeholder="ops@metrorentals.com"
                    />
                    <Input
                      label="Business Phone"
                      type="tel"
                      required
                      value={businessPhone}
                      onChange={(e) => setBusinessPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Registration Number (Optional)"
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                    />
                    <Input
                      label="Tax ID (Optional)"
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-between gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep(isAuthenticated ? 1 : 2)}
                  >
                    Back
                  </Button>
                  <Button type="button" variant="primary" onClick={() => handleNextStep(4)}>
                    Continue
                  </Button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-semibold tracking-[-0.2px] text-foreground sm:text-2xl">
                    Documents &amp; review
                  </h1>
                  <p className="mt-1 text-sm text-muted">
                    Upload verification documents (stored privately) and submit your application.
                  </p>
                </div>

                {isAuthenticated ? (
                  <DocumentUploader paths={documentPaths} onChange={setDocumentPaths} />
                ) : (
                  <div className="rounded-[6px] border border-border bg-background p-4 text-xs text-muted">
                    You can upload private verification documents immediately after creating your
                    account on the next screen.
                  </div>
                )}

                <dl className="divide-y divide-border rounded-[6px] border border-border bg-background text-xs">
                  <div className="flex items-center justify-between p-3">
                    <dt className="text-muted">Business Name</dt>
                    <dd className="font-medium text-foreground">{businessName || "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between p-3">
                    <dt className="text-muted">Business Email</dt>
                    <dd className="font-medium text-foreground">{businessEmail || "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between p-3">
                    <dt className="text-muted">Business Phone</dt>
                    <dd className="font-medium tabular-nums text-foreground">
                      {businessPhone || "—"}
                    </dd>
                  </div>
                </dl>

                <div className="flex justify-between gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={() => setStep(3)}>
                    Back
                  </Button>
                  <Button type="submit" variant="accent" isLoading={isLoading}>
                    Submit Provider Application
                  </Button>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-[6px] border border-danger/30 bg-danger-container p-3 text-xs text-on-danger-container"
              >
                {error}
              </p>
            )}
            {infoMessage && (
              <p
                role="status"
                className="rounded-[6px] border border-success/30 bg-success-container p-3 text-xs text-on-success-container"
              >
                {infoMessage}
              </p>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
