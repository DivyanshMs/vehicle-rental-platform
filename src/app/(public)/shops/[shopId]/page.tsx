import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

export const instant = false;

export default async function PublicShopPage({
  params,
}: {
  params: Promise<{ shopId: string }>;
}) {
  const { shopId } = await params;
  const supabase = createSupabaseAdminClient();

  const { data: shop } = await supabase
    .from("rental_shops")
    .select("*, providers!inner(business_name, verification_status, is_suspended)")
    .eq("id", shopId)
    .eq("verification_status", "approved")
    .eq("is_active", true)
    .eq("providers.verification_status", "approved")
    .eq("providers.is_suspended", false)
    .maybeSingle<RentalShopRow & { providers: { business_name: string } }>();

  if (!shop) {
    notFound();
  }

  const { data: vehicles } = await supabase
    .from("vehicles")
    .select("*, vehicle_images(*)")
    .eq("shop_id", shop.id)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .returns<Array<VehicleRow & { vehicle_images: VehicleImageRow[] }>>();

  return (
    <section className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{shop.name}</h1>
          <p className="text-sm text-muted">
            {shop.address_line}, {shop.city}, {shop.state} {shop.postal_code}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="info">{shop.providers.business_name}</Badge>
          <Badge variant={shop.delivery_enabled ? "success" : "default"}>
            {shop.delivery_enabled
              ? `Delivery Available (${shop.delivery_radius_km ?? "any"} km · ₹${shop.delivery_fee})`
              : "Shop Pickup Only"}
          </Badge>
        </div>
      </div>

      {shop.description && <p className="text-sm text-muted">{shop.description}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(vehicles ?? []).map((v) => {
          const primaryImg = v.vehicle_images.find((i) => i.is_primary) ?? v.vehicle_images[0];
          return (
            <Link key={v.id} href={`/vehicles/${v.id}`}>
              <Card className="h-full overflow-hidden hover:border-primary">
                {primaryImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={primaryImg.public_url}
                    alt={v.title}
                    className="h-44 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-44 items-center justify-center bg-surface-muted text-xs text-muted">
                    No photo
                  </div>
                )}
                <CardHeader>
                  <CardTitle>{v.title}</CardTitle>
                  <CardDescription className="capitalize">
                    {v.category}, {v.transmission}, {v.fuel_type}
                  </CardDescription>
                </CardHeader>
                <CardContent className="text-sm font-semibold text-primary">
                  {formatCurrency(v.daily_rate, v.currency)} / day
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
