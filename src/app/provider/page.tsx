import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireProviderPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RentalShopRow } from "@/types/database";

export const instant = false;

const statusVariantMap = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
} as const;

export default async function ProviderOverviewPage() {
  const ctx = await requireProviderPage("/provider");
  const provider = ctx.provider;

  let shops: RentalShopRow[] = [];
  if (provider) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("rental_shops")
      .select("*")
      .eq("provider_id", provider.id)
      .returns<RentalShopRow[]>();
    shops = data ?? [];
  }

  const approvedShops = shops.filter((s) => s.verification_status === "approved").length;
  const pendingShops = shops.filter((s) => s.verification_status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Provider Overview</h1>
          <p className="text-sm text-muted">
            Manage your verification application, rental shops, vehicles, and bookings.
          </p>
        </div>
        {provider?.verification_status === "approved" && (
          <Link href="/provider/shops/new">
            <Button>Create Rental Shop</Button>
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Verification Status</CardTitle>
            <CardDescription>{provider?.business_name ?? "No application"}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            {provider ? (
              <Badge variant={statusVariantMap[provider.verification_status]}>
                {provider.verification_status.toUpperCase()}
              </Badge>
            ) : (
              <Badge variant="default">NOT SUBMITTED</Badge>
            )}
            <Link href="/provider/application">
              <Button variant="ghost" size="sm">
                View Application
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rental Shops</CardTitle>
            <CardDescription>Multi-shop locations</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-sm text-muted">
              <span className="text-2xl font-bold text-foreground">{shops.length}</span> total (
              {approvedShops} approved, {pendingShops} pending)
            </div>
            <Link href="/provider/shops">
              <Button variant="ghost" size="sm">
                Manage
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Public Visibility</CardTitle>
            <CardDescription>Marketplace discovery status</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted">
            {provider?.verification_status === "approved" && approvedShops > 0
              ? "Approved shops are eligible for public discovery once active vehicles are added."
              : "Only approved providers and approved shops appear in public search results."}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
