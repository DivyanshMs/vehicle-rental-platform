import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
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

export default async function ProviderShopsPage() {
  const ctx = await requireProviderPage("/provider/shops");
  const provider = ctx.provider;
  const isProviderApproved = provider?.verification_status === "approved" && !provider.is_suspended;

  let shops: RentalShopRow[] = [];
  if (provider) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("rental_shops")
      .select("*")
      .eq("provider_id", provider.id)
      .order("created_at", { ascending: false })
      .returns<RentalShopRow[]>();
    shops = data ?? [];
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Rental Shops</h1>
          <p className="text-sm text-muted">
            Manage your physical rental locations, operating hours, and delivery settings.
          </p>
        </div>
        {isProviderApproved && (
          <Link href="/provider/shops/new">
            <Button>Create New Shop</Button>
          </Link>
        )}
      </div>

      {!isProviderApproved && (
        <div className="rounded-lg border border-warning/30 bg-warning-container p-4 text-sm text-on-warning-container">
          Your provider application must be approved by an administrator before you can create
          rental shops.
        </div>
      )}

      {shops.length === 0 ? (
        <EmptyState
          title="No rental shops yet"
          description={
            isProviderApproved
              ? "Create your first rental shop to configure location, hours, and delivery."
              : "Once your provider application is approved, you can add one or more rental shops."
          }
          action={
            isProviderApproved ? (
              <Link href="/provider/shops/new">
                <Button>Create New Shop</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {shops.map((shop) => (
            <Card key={shop.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle>{shop.name}</CardTitle>
                  <CardDescription>
                    {shop.address_line}, {shop.city}, {shop.state}
                  </CardDescription>
                </div>
                <Badge variant={statusVariantMap[shop.verification_status]}>
                  {shop.verification_status.toUpperCase()}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted">
                <div className="flex flex-wrap gap-2">
                  <Badge variant={shop.is_active ? "info" : "default"}>
                    {shop.is_active ? "Active" : "Inactive"}
                  </Badge>
                  <Badge variant={shop.delivery_enabled ? "success" : "default"}>
                    {shop.delivery_enabled
                      ? `Delivery (${shop.delivery_radius_km ?? "any"} km · ₹${shop.delivery_fee})`
                      : "Pickup Only"}
                  </Badge>
                </div>
                <p className="text-xs font-mono">
                  Coords: {shop.latitude.toFixed(5)}, {shop.longitude.toFixed(5)}
                </p>
                {shop.rejection_reason && (
                  <p className="rounded-md bg-danger-container p-2 text-xs text-on-danger-container">
                    Reason: {shop.rejection_reason}
                  </p>
                )}
                <Link href={`/provider/shops/${shop.id}`} className="inline-block">
                  <Button variant="outline" size="sm">
                    Edit Shop Profile
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
