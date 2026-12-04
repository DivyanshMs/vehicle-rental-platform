"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DocumentUploader } from "@/components/provider/document-uploader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ProviderRow } from "@/types/database";

export function ProviderApplicationForm({ provider }: { provider: ProviderRow }) {
  const router = useRouter();
  const isLocked =
    provider.verification_status === "approved" || provider.verification_status === "suspended";

  const [businessName, setBusinessName] = useState(provider.business_name);
  const [businessEmail, setBusinessEmail] = useState(provider.business_email);
  const [businessPhone, setBusinessPhone] = useState(provider.business_phone);
  const [registrationNumber, setRegistrationNumber] = useState(provider.registration_number ?? "");
  const [taxId, setTaxId] = useState(provider.tax_id ?? "");
  const [documentPaths, setDocumentPaths] = useState<string[]>(
    Array.isArray(provider.document_paths) ? provider.document_paths : []
  );

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isLocked) return;

    setError(null);
    setSaved(false);
    setIsLoading(true);

    try {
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

      const data = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "Failed to update application.");
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Application Details</CardTitle>
        <CardDescription>
          {isLocked
            ? "Approved or suspended applications cannot be edited directly."
            : "Update your business details or verification documents and resubmit for review."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Business Name"
            required
            disabled={isLocked}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Business Email"
              type="email"
              required
              disabled={isLocked}
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
            />
            <Input
              label="Business Phone"
              type="tel"
              required
              disabled={isLocked}
              value={businessPhone}
              onChange={(e) => setBusinessPhone(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Registration Number"
              disabled={isLocked}
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
            />
            <Input
              label="Tax ID"
              disabled={isLocked}
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
            />
          </div>

          <DocumentUploader
            paths={documentPaths}
            onChange={setDocumentPaths}
            disabled={isLocked}
          />

          {error && (
            <p
              role="alert"
              className="rounded-[6px] border border-danger/30 bg-danger-container p-3 text-xs text-on-danger-container"
            >
              {error}
            </p>
          )}
          {saved && (
            <p
              role="status"
              className="rounded-[6px] border border-success/30 bg-success-container p-3 text-xs text-on-success-container"
            >
              Application updated and submitted for verification.
            </p>
          )}

          {!isLocked && (
            <Button type="submit" variant="accent" isLoading={isLoading}>
              {provider.verification_status === "rejected"
                ? "Resubmit Application"
                : "Update Application"}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
