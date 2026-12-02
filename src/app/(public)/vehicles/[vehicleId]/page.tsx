import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { VehicleAvailabilityChecker } from "@/components/customer/vehicle-availability-checker";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

export const instant = false;

export default async function PublicVehiclePage({
  params,
}: {
  params: Promise<{ vehicleId: string }>;
}) {
  await connection();
  const { vehicleId } = await params;
  const supabase = createSupabaseAdminClient();

  const { data: vehicle } = await supabase
    .from("vehicles")
    .select(
      "*, vehicle_images(*), rental_shops!inner(id, name, address_line, city, state, delivery_enabled, delivery_fee, verification_status, is_active, providers!inner(business_name, verification_status, is_suspended))"
    )
    .eq("id", vehicleId)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .eq("rental_shops.verification_status", "approved")
    .eq("rental_shops.is_active", true)
    .eq("rental_shops.providers.verification_status", "approved")
    .eq("rental_shops.providers.is_suspended", false)
    .maybeSingle<
      VehicleRow & {
        vehicle_images: VehicleImageRow[];
        rental_shops: RentalShopRow & { providers: { business_name: string } };
      }
    >();

  if (!vehicle) {
    notFound();
  }

  const nowIso = new Date().toISOString();
  const { data: activeBookingNow } = await supabase
    .from("bookings")
    .select("end_time")
    .eq("vehicle_id", vehicle.id)
    .in("status", ["pending", "confirmed", "active"])
    .lte("start_time", nowIso)
    .gt("end_time", nowIso)
    .order("end_time", { ascending: false })
    .limit(1)
    .maybeSingle<{ end_time: string }>();

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{vehicle.title}</h1>
          <p className="text-sm text-muted">
            <Link href={`/shops/${vehicle.rental_shops.id}`} className="hover:underline">
              {vehicle.rental_shops.name}
            </Link>{" "}
            · {vehicle.rental_shops.city}, {vehicle.rental_shops.state}
          </p>
        </div>
        <div className="flex gap-2">
          <Badge variant="info">{vehicle.category}</Badge>
          <Badge variant={vehicle.rental_shops.delivery_enabled ? "success" : "default"}>
            {vehicle.rental_shops.delivery_enabled ? "Delivery Supported" : "Pickup Only"}
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {vehicle.vehicle_images.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {vehicle.vehicle_images.map((img) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={img.id}
                  src={img.public_url}
                  alt={vehicle.title}
                  className="h-52 w-full rounded-xl border border-border object-cover"
                />
              ))}
            </div>
          ) : (
            <div className="flex h-52 items-center justify-center rounded-xl border border-border bg-surface-muted text-sm text-muted">
              No photographs available
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Specifications &amp; Pricing</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
              <p>Make / Model: {vehicle.make} {vehicle.model} ({vehicle.year})</p>
              <p>Transmission: {vehicle.transmission}</p>
              <p>Fuel Type: {vehicle.fuel_type}</p>
              <p>Seating Capacity: {vehicle.seating_capacity}</p>
              <p className="font-semibold text-primary">
                Daily Rate: {formatCurrency(vehicle.daily_rate, vehicle.currency)}
              </p>
              {vehicle.hourly_rate !== null && (
                <p>Hourly Rate: {formatCurrency(vehicle.hourly_rate, vehicle.currency)}</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <VehicleAvailabilityChecker
            vehicleId={vehicle.id}
            deliveryEnabled={vehicle.rental_shops.delivery_enabled}
            currentlyBookedUntil={activeBookingNow?.end_time ?? null}
          />
        </div>
      </div>
    </section>
  );
}
