import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireProviderPage } from "@/lib/auth/session";
import { formatCurrency } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

export const instant = false;

type VehicleWithRelations = VehicleRow & {
  rental_shops: Pick<RentalShopRow, "id" | "name" | "city" | "verification_status"> | null;
  vehicle_images: VehicleImageRow[];
};

export default async function ProviderVehiclesPage() {
  const ctx = await requireProviderPage("/provider/vehicles");
  const provider = ctx.provider;
  const isProviderApproved = provider?.verification_status === "approved" && !provider.is_suspended;

  let vehicles: VehicleWithRelations[] = [];
  let shopCount = 0;

  if (provider) {
    const supabase = await createSupabaseServerClient();
    const [{ data: vData }, { count }] = await Promise.all([
      supabase
        .from("vehicles")
        .select("*, rental_shops(id, name, city, verification_status), vehicle_images(*)")
        .eq("provider_id", provider.id)
        .order("created_at", { ascending: false })
        .returns<VehicleWithRelations[]>(),
      supabase
        .from("rental_shops")
        .select("id", { count: "exact", head: true })
        .eq("provider_id", provider.id),
    ]);
    vehicles = vData ?? [];
    shopCount = count ?? 0;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Vehicle Inventory</h1>
          <p className="text-sm text-muted">
            Manage physical vehicle units, pricing, photographs, and maintenance availability.
          </p>
        </div>
        {isProviderApproved && shopCount > 0 && (
          <Link href="/provider/vehicles/new">
            <Button>Add Physical Vehicle</Button>
          </Link>
        )}
      </div>

      {!isProviderApproved && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Your provider application must be approved before you can add vehicles.
        </div>
      )}

      {isProviderApproved && shopCount === 0 && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          Create a rental shop first before adding physical vehicles.{" "}
          <Link href="/provider/shops/new" className="font-medium underline">
            Create Shop
          </Link>
        </div>
      )}

      {vehicles.length === 0 ? (
        <EmptyState
          title="No vehicles in inventory"
          description="Add individual physical vehicles to your shops with pricing, specs, and photos."
          action={
            isProviderApproved && shopCount > 0 ? (
              <Link href="/provider/vehicles/new">
                <Button>Add Physical Vehicle</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {vehicles.map((vehicle) => {
            const primaryImg =
              vehicle.vehicle_images.find((i) => i.is_primary) ?? vehicle.vehicle_images[0];
            const inMaintenance = vehicle.specs?.maintenance_status === "in_maintenance";
            const deposit = Number(vehicle.specs?.security_deposit ?? 0);

            return (
              <Card key={vehicle.id} className="overflow-hidden">
                {primaryImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={primaryImg.public_url}
                    alt={vehicle.title}
                    className="h-44 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-44 items-center justify-center bg-surface-muted text-xs text-muted">
                    No photo uploaded
                  </div>
                )}
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle>{vehicle.title}</CardTitle>
                      <CardDescription>
                        {vehicle.unit_identifier} · {vehicle.rental_shops?.name ?? "Shop"}
                      </CardDescription>
                    </div>
                    <Badge variant={vehicle.is_active ? "success" : "default"}>
                      {vehicle.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="info">{vehicle.category}</Badge>
                    {inMaintenance && <Badge variant="warning">In Maintenance</Badge>}
                    {vehicle.is_moderated_disabled && <Badge variant="danger">Moderated</Badge>}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      {formatCurrency(vehicle.daily_rate, vehicle.currency)} / day
                    </span>
                    <span>Deposit: {formatCurrency(deposit, vehicle.currency)}</span>
                  </div>
                  <Link href={`/provider/vehicles/${vehicle.id}`} className="inline-block">
                    <Button variant="outline" size="sm">
                      Manage Vehicle
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
