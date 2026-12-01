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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Provider Application</h1>
        <p className="text-sm text-muted">
          Track your verification status and upload private business documents for review.
        </p>
      </div>

      {provider ? (
        <>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle>{provider.business_name}</CardTitle>
                <CardDescription>{provider.business_email}</CardDescription>
              </div>
              <Badge variant={statusVariantMap[provider.verification_status]}>
                {provider.verification_status.toUpperCase()}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              {provider.rejection_reason && (
                <p className="rounded-lg bg-red-50 p-3 text-danger">
                  Reason: {provider.rejection_reason}
                </p>
              )}
              {provider.verification_status === "pending" && (
                <p className="rounded-lg bg-amber-50 p-3 text-amber-800">
                  Your application is pending administrator review. Shops and vehicles cannot be
                  published until approved.
                </p>
              )}
              {provider.verification_status === "approved" && (
                <p className="rounded-lg bg-emerald-50 p-3 text-emerald-700">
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
