import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { VehicleAvailabilityChecker } from "@/components/customer/vehicle-availability-checker";
import { VehiclePhotoGallery } from "@/components/customer/vehicle-photo-gallery";
import { Badge } from "@/components/ui/badge";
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
    .in("status", ["pending", "confirmed", "out_for_delivery", "active"])
    .lte("start_time", nowIso)
    .gt("end_time", nowIso)
    .order("end_time", { ascending: false })
    .limit(1)
    .maybeSingle<{ end_time: string }>();

  const extraSpecs = Object.entries(vehicle.specs ?? {}).filter(
    ([, val]) => val !== null && val !== undefined && val !== ""
  );

function formatMakeModelYear(make: string, model: string, year: number): string {
  const m1 = make.trim();
  const m2 = model.trim();
  if (!m2 || m1.toLowerCase().endsWith(m2.toLowerCase())) {
    return `${m1} (${year})`;
  }
  return `${m1} ${m2} (${year})`;
}

function formatSpecValue(key: string, val: unknown, currency: string): string {
  if (typeof val === "boolean") {
    return val ? "Yes" : "No";
  }
  if (
    (key === "security_deposit" || key.endsWith("_fee") || key.endsWith("_deposit")) &&
    (typeof val === "number" || (typeof val === "string" && /^\d+(\.\d+)?$/.test(val.trim())))
  ) {
    return formatCurrency(Number(val), currency);
  }
  return String(val);
}

  return (
    <section className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* 1. Breadcrumb Navigation */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 overflow-x-auto whitespace-nowrap text-xs text-muted"
      >
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/search" className="hover:text-foreground">
          Explore Vehicles
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href={`/search?category=${encodeURIComponent(vehicle.category)}`}
          className="capitalize hover:text-foreground"
        >
          {vehicle.category}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-foreground">{vehicle.title}</span>
      </nav>

      {/* 2. Photographic Presentation */}
      <VehiclePhotoGallery title={vehicle.title} images={vehicle.vehicle_images ?? []} />

      {/* 3. Two-Column Layout: Vehicle Info (Left 7 cols) + Sticky Booking Panel (Right 5 cols) */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          {/* Title, Status Tags & Rental Shop Bar */}
          <div className="space-y-4 border-b border-border pb-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="capitalize">
                {vehicle.category}
              </Badge>
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-border bg-surface px-2 py-0.5 text-xs font-medium text-foreground">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeBookingNow ? "bg-warning" : "bg-success"
                  }`}
                  aria-hidden="true"
                />
                {activeBookingNow ? "Booked now (future dates open)" : "Available"}
              </span>
              {vehicle.rental_shops.delivery_enabled ? (
                <Badge variant="accent">Delivery Supported</Badge>
              ) : (
                <Badge variant="default">Pickup Only</Badge>
              )}
            </div>

            <h1 className="text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[32px] sm:leading-[38px]">
              {vehicle.title}
            </h1>

            {/* Rental Shop Info Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-foreground">
                    {vehicle.rental_shops.name}
                  </h2>
                  <Badge variant="accent">Verified provider</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {vehicle.rental_shops.address_line}, {vehicle.rental_shops.city},{" "}
                  {vehicle.rental_shops.state}
                </p>
              </div>
              <Link
                href={`/shops/${vehicle.rental_shops.id}`}
                className="shrink-0 text-[13px] font-medium text-foreground hover:underline"
              >
                View shop fleet
              </Link>
            </div>
          </div>

          {/* Specifications Table */}
          <div className="space-y-3 border-b border-border pb-6">
            <h2 className="text-xl font-semibold tracking-[-0.2px] text-foreground">
              Vehicle specifications
            </h2>
            <dl className="grid grid-cols-1 divide-y divide-border rounded-lg border border-border bg-surface sm:grid-cols-2">
              <div className="flex items-center justify-between p-4 sm:border-r sm:border-border">
                <dt className="text-xs text-muted">Make &amp; model</dt>
                <dd className="text-[13px] font-medium text-foreground">
                  {formatMakeModelYear(vehicle.make, vehicle.model, vehicle.year)}
                </dd>
              </div>
              <div className="flex items-center justify-between p-4">
                <dt className="text-xs text-muted">Vehicle type</dt>
                <dd className="text-[13px] font-medium capitalize text-foreground">
                  {vehicle.category}
                </dd>
              </div>
              <div className="flex items-center justify-between p-4 sm:border-r sm:border-border">
                <dt className="text-xs text-muted">Transmission</dt>
                <dd className="text-[13px] font-medium capitalize text-foreground">
                  {vehicle.transmission}
                </dd>
              </div>
              <div className="flex items-center justify-between p-4">
                <dt className="text-xs text-muted">Fuel type</dt>
                <dd className="text-[13px] font-medium capitalize text-foreground">
                  {vehicle.fuel_type}
                </dd>
              </div>
              <div className="flex items-center justify-between p-4 sm:border-r sm:border-border">
                <dt className="text-xs text-muted">Seating capacity</dt>
                <dd className="text-[13px] font-medium tabular-nums text-foreground">
                  {vehicle.seating_capacity}
                </dd>
              </div>
              <div className="flex items-center justify-between p-4">
                <dt className="text-xs text-muted">Unit ID</dt>
                <dd className="text-[13px] font-medium tabular-nums text-foreground">
                  {vehicle.unit_identifier}
                </dd>
              </div>
              {extraSpecs.map(([key, val], idx) => (
                <div
                  key={key}
                  className={`flex items-center justify-between p-4 ${
                    idx % 2 === 0 ? "sm:border-r sm:border-border" : ""
                  }`}
                >
                  <dt className="text-xs capitalize text-muted">{key.replace(/_/g, " ")}</dt>
                  <dd className="text-[13px] font-medium tabular-nums text-foreground">
                    {formatSpecValue(key, val, vehicle.currency)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Pricing & Rental Conditions */}
          <div className="space-y-3">
            <h2 className="text-xl font-semibold tracking-[-0.2px] text-foreground">
              Pricing &amp; rental conditions
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface p-4">
                <span className="text-xs text-muted">Daily rate</span>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {formatCurrency(vehicle.daily_rate, vehicle.currency)}{" "}
                  <span className="text-xs font-normal text-muted">/ day</span>
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-4">
                <span className="text-xs text-muted">Hourly rate</span>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {vehicle.hourly_rate !== null ? (
                    <>
                      {formatCurrency(vehicle.hourly_rate, vehicle.currency)}{" "}
                      <span className="text-xs font-normal text-muted">/ hour</span>
                    </>
                  ) : (
                    <span className="text-base font-medium text-muted">Daily rentals only</span>
                  )}
                </p>
              </div>
            </div>
            {vehicle.rental_shops.delivery_enabled && (
              <p className="text-xs text-muted">
                Optional doorstep delivery available from {vehicle.rental_shops.name} for{" "}
                <strong className="font-semibold tabular-nums text-foreground">
                  {formatCurrency(vehicle.rental_shops.delivery_fee, vehicle.currency)}
                </strong>
                .
              </p>
            )}
          </div>
        </div>

        {/* Sticky Booking Panel */}
        <div className="lg:sticky lg:top-20 lg:col-span-5">
          <VehicleAvailabilityChecker
            vehicleId={vehicle.id}
            deliveryEnabled={vehicle.rental_shops.delivery_enabled}
            currentlyBookedUntil={activeBookingNow?.end_time ?? null}
            dailyRate={Number(vehicle.daily_rate)}
            currency={vehicle.currency}
          />
        </div>
      </div>
    </section>
  );
}
