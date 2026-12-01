"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { DocumentUploader } from "@/components/provider/document-uploader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function BecomeProviderPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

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
    supabase.auth.getUser().then(({ data }) => {
      setIsAuthenticated(Boolean(data.user));
    });
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setIsLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();

      if (!isAuthenticated) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/provider/application`,
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (!data.session) {
          setInfoMessage(
            "Account created. Please verify your email, then log in to submit your provider application."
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
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <Card>
        <CardHeader>
          <CardTitle>Register as a Rental Provider</CardTitle>
          <CardDescription>
            Submit your business application. All new provider applications start in pending
            verification status and require administrator approval before going live.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {isAuthenticated === false && (
              <div className="space-y-4 rounded-lg border border-border bg-surface-muted/40 p-4">
                <h2 className="text-sm font-semibold text-foreground">Account Credentials</h2>
                <Input
                  label="Full Name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <Input
                  label="Account Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  label="Password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-foreground">Business Details</h2>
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
                />
                <Input
                  label="Business Phone"
                  type="tel"
                  required
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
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
              {isAuthenticated && (
                <DocumentUploader paths={documentPaths} onChange={setDocumentPaths} />
              )}
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-danger">
                {error}
              </p>
            )}
            {infoMessage && (
              <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">
                {infoMessage}
              </p>
            )}

            <Button type="submit" className="w-full" isLoading={isLoading}>
              Submit Provider Application
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-muted">
            Already submitted an application?{" "}
            <Link href="/provider/application" className="hover:text-foreground hover:underline">
              Check application status
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
