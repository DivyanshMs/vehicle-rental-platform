import { ProviderApplicationForm } from "@/components/provider/provider-application-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireProviderPage } from "@/lib/auth/session";

export const instant = false;

const statusVariantMap = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
} as const;

export default async function ProviderApplicationPage() {
  const ctx = await requireProviderPage("/provider/application");
  const provider = ctx.provider;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.3px] text-foreground">
          Provider Application
        </h1>
        <p className="mt-1 text-sm text-muted">
          Track your verification status and upload private business documents for review.
        </p>
      </div>

      {provider ? (
        <>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border">
              <div>
                <CardTitle>{provider.business_name}</CardTitle>
                <CardDescription>{provider.business_email}</CardDescription>
              </div>
              <Badge variant={statusVariantMap[provider.verification_status]}>
                {provider.verification_status.toUpperCase()}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-sm text-muted">
              {provider.rejection_reason && (
                <p className="rounded-[6px] border border-danger/30 bg-danger-container p-3 text-xs text-on-danger-container">
                  Reason: {provider.rejection_reason}
                </p>
              )}
              {provider.verification_status === "pending" && (
                <p className="rounded-[6px] border border-warning/30 bg-warning-container p-3 text-xs text-on-warning-container">
                  Your application is pending administrator review. Shops and vehicles cannot be
                  published until approved.
                </p>
              )}
              {provider.verification_status === "approved" && (
                <p className="rounded-[6px] border border-success/30 bg-success-container p-3 text-xs text-on-success-container">
                  Your provider account is approved. You can now create and manage rental shops.
                </p>
              )}
            </CardContent>
          </Card>

          <ProviderApplicationForm provider={provider} />
        </>
      ) : (
        <Card>
          <CardContent className="py-6 text-sm text-muted">
            No provider application found for your account.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
