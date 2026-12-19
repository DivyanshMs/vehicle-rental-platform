"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ProviderRow } from "@/types/database";
import type { VerificationStatus } from "@/types/domain";

const statusVariantMap = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
} as const;

type FilterTab = "all" | VerificationStatus;

export function ProviderVerificationList({ initialProviders }: { initialProviders: ProviderRow[] }) {
  const router = useRouter();
  const [providers, setProviders] = useState(initialProviders);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [reasonModal, setReasonModal] = useState<{
    providerId: string;
    action: "reject" | "suspend";
    businessName: string;
  } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [signedDocs, setSignedDocs] = useState<Record<string, Array<{ path: string; signedUrl: string | null }>>>({});

  const visibleProviders =
    filter === "all" ? providers : providers.filter((p) => p.verification_status === filter);

  async function runAction(
    providerId: string,
    action: "approve" | "reject" | "suspend" | "reactivate",
    rejectionReason?: string
  ) {
    setError(null);
    setBusyId(providerId);
    try {
      const res = await fetch(`/api/admin/providers/${providerId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, rejection_reason: rejectionReason }),
      });

      const data = (await res.json()) as {
        provider?: ProviderRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.provider) {
        setError(data.error?.message ?? "Failed to update provider status.");
        return;
      }

      setProviders((prev) => prev.map((p) => (p.id === providerId ? data.provider! : p)));
      setReasonModal(null);
      setReasonText("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleInspectDocuments(providerId: string) {
    setError(null);
    const res = await fetch(`/api/admin/providers/${providerId}/documents`);
    const data = (await res.json()) as {
      documents?: Array<{ path: string; signedUrl: string | null }>;
      error?: { message?: string };
    };
    if (!res.ok || !data.documents) {
      setError(data.error?.message ?? "Failed to load verification documents.");
      return;
    }
    setSignedDocs((prev) => ({ ...prev, [providerId]: data.documents! }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["all", "pending", "approved", "rejected", "suspended"] as const).map((tab) => (
          <Button
            key={tab}
            variant={filter === tab ? "primary" : "outline"}
            size="sm"
            onClick={() => setFilter(tab)}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </Button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}

      {visibleProviders.length === 0 ? (
        <EmptyState
          title="No provider applications"
          description="No provider records match the selected status filter."
        />
      ) : (
        <div className="space-y-4">
          {visibleProviders.map((provider) => {
            const docCount = Array.isArray(provider.document_paths)
              ? provider.document_paths.length
              : 0;
            const loadedDocs = signedDocs[provider.id];

            return (
              <Card key={provider.id}>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle>{provider.business_name}</CardTitle>
                    <CardDescription>
                      {provider.business_email} · {provider.business_phone}
                    </CardDescription>
                  </div>
                  <Badge variant={statusVariantMap[provider.verification_status]}>
                    {provider.verification_status.toUpperCase()}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted">
                  <div className="flex flex-wrap gap-4 text-xs">
                    {provider.registration_number && (
                      <span>Reg #: {provider.registration_number}</span>
                    )}
                    {provider.tax_id && <span>Tax ID: {provider.tax_id}</span>}
                    <span>Documents: {docCount}</span>
                  </div>

                  {provider.rejection_reason && (
                    <p className="rounded-md bg-danger-container p-2 text-xs text-on-danger-container">
                      Reason: {provider.rejection_reason}
                    </p>
                  )}

                  {docCount > 0 && (
                    <div className="space-y-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleInspectDocuments(provider.id)}
                      >
                        Generate Signed Document Links (60s)
                      </Button>
                      {loadedDocs && (
                        <ul className="space-y-1 text-xs">
                          {loadedDocs.map((doc) => (
                            <li key={doc.path}>
                              {doc.signedUrl ? (
                                <a
                                  href={doc.signedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary underline"
                                >
                                  {doc.path.split("/").pop()}
                                </a>
                              ) : (
                                <span>{doc.path} (unavailable)</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    {(provider.verification_status === "pending" ||
                      provider.verification_status === "rejected") && (
                      <Button
                        size="sm"
                        isLoading={busyId === provider.id}
                        onClick={() => runAction(provider.id, "approve")}
                      >
                        Approve Provider
                      </Button>
                    )}
                    {provider.verification_status === "pending" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setReasonModal({
                            providerId: provider.id,
                            action: "reject",
                            businessName: provider.business_name,
                          })
                        }
                      >
                        Reject
                      </Button>
                    )}
                    {provider.verification_status === "approved" && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setReasonModal({
                            providerId: provider.id,
                            action: "suspend",
                            businessName: provider.business_name,
                          })
                        }
                      >
                        Suspend
                      </Button>
                    )}
                    {provider.verification_status === "suspended" && (
                      <Button
                        size="sm"
                        isLoading={busyId === provider.id}
                        onClick={() => runAction(provider.id, "reactivate")}
                      >
                        Reactivate
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(reasonModal)}
        onClose={() => {
          setReasonModal(null);
          setReasonText("");
        }}
        title={
          reasonModal?.action === "reject"
            ? `Reject ${reasonModal.businessName}`
            : `Suspend ${reasonModal?.businessName ?? "Provider"}`
        }
        description="Provide a clear reason for the provider and audit log."
      >
        <div className="space-y-4">
          <Input
            label="Reason"
            required
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="Missing business registration document..."
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setReasonModal(null);
                setReasonText("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!reasonText.trim() || !reasonModal}
              isLoading={busyId === reasonModal?.providerId}
              onClick={() => {
                if (reasonModal) {
                  runAction(reasonModal.providerId, reasonModal.action, reasonText);
                }
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
