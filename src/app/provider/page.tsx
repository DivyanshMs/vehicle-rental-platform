import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireProviderPage } from "@/lib/auth/session";
import { fetchProviderBookings, type ProviderBookingWithDetails } from "@/lib/booking/provider-bookings";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

export const instant = false;

const statusVariantMap = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  suspended: "danger",
} as const;

const bookingStatusVariant = {
  pending: "warning",
  confirmed: "info",
  out_for_delivery: "accent",
  active: "success",
  completed: "success",
  cancelled_by_customer: "default",
  cancelled_by_provider: "danger",
  cancelled_by_admin: "danger",
  no_show: "danger",
  expired: "default",
} as const;

type ProviderVehiclePreview = VehicleRow & {
  rental_shops: { id: string; name: string } | null;
  vehicle_images: Array<Pick<VehicleImageRow, "id" | "public_url" | "is_primary">>;
};

export default async function ProviderOverviewPage() {
  const ctx = await requireProviderPage("/provider");
  const provider = ctx.provider;

  let shops: RentalShopRow[] = [];
  let vehicles: ProviderVehiclePreview[] = [];
  let bookings: ProviderBookingWithDetails[] = [];

  if (provider) {
    const supabase = await createSupabaseServerClient();
    const [{ data: shopsData }, { data: vehiclesData }, bookingsRes] = await Promise.all([
      supabase
        .from("rental_shops")
        .select("*")
        .eq("provider_id", provider.id)
        .returns<RentalShopRow[]>(),
      supabase
        .from("vehicles")
        .select("*, rental_shops(id, name), vehicle_images(id, public_url, is_primary)")
        .eq("provider_id", provider.id)
        .order("created_at", { ascending: false })
        .returns<ProviderVehiclePreview[]>(),
      fetchProviderBookings(provider.id),
    ]);

    shops = shopsData ?? [];
    vehicles = vehiclesData ?? [];
    bookings = bookingsRes.bookings;
  }

  const isApproved = provider?.verification_status === "approved";
  const approvedShops = shops.filter((s) => s.verification_status === "approved").length;
  const activeVehicles = vehicles.filter((v) => v.is_active && !v.is_moderated_disabled).length;
  const pendingBookings = bookings.filter((b) => b.status === "pending").length;
  const activeOrConfirmedBookings = bookings.filter(
    (b) => b.status === "confirmed" || b.status === "active"
  ).length;

  const recentBookings = [...bookings]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 5);
  const fleetPreview = vehicles.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">
              {provider?.business_name ?? "Provider Portal"}
            </span>
            {provider ? (
              <Badge variant={statusVariantMap[provider.verification_status]}>
                {provider.verification_status.toUpperCase()}
              </Badge>
            ) : (
              <Badge variant="default">NOT SUBMITTED</Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.4px] text-foreground sm:text-[32px] sm:leading-[38px]">
            Welcome, {ctx.profile.full_name || provider?.business_name || "Provider"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Today’s fleet status, shop verification, and incoming booking activity.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {isApproved ? (
            <>
              <Link href="/provider/vehicles/new" className="col-span-2 sm:col-span-1">
                <Button variant="accent" className="w-full sm:w-auto">
                  + Add Vehicle
                </Button>
              </Link>
              <Link href="/provider/vehicles">
                <Button variant="outline" className="w-full sm:w-auto">
                  Manage Vehicles
                </Button>
              </Link>
              <Link href="/provider/bookings">
                <Button variant="outline" className="w-full sm:w-auto">
                  View Bookings
                </Button>
              </Link>
              <Link href="/provider/shops" className="col-span-2 sm:col-span-1">
                <Button variant="outline" className="w-full sm:w-auto">
                  Manage Shops
                </Button>
              </Link>
            </>
          ) : (
            <Link href="/provider/application" className="col-span-2 sm:col-span-1">
              <Button variant="primary" className="w-full sm:w-auto">
                View Application
              </Button>
            </Link>
          )}
        </div>
      </section>

      {/* 4-Card KPI Overview Grid */}
      <section aria-label="Business overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <span className="text-xs font-medium text-muted">Total vehicles</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground sm:text-[32px]">
              {vehicles.length}
            </span>
            <span className="text-xs tabular-nums text-muted">
              Across {shops.length} {shops.length === 1 ? "shop" : "shops"}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <span className="text-xs font-medium text-muted">Active vehicles</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground sm:text-[32px]">
              {activeVehicles}
            </span>
            <span className="text-xs tabular-nums text-muted">
              {vehicles.length - activeVehicles} inactive
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">Pending requests</span>
            {pendingBookings > 0 && (
              <span className="h-2 w-2 rounded-full bg-accent ring-1 ring-primary" aria-hidden="true" />
            )}
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground sm:text-[32px]">
              {pendingBookings}
            </span>
            <span className="text-xs text-muted">Awaiting action</span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <span className="text-xs font-medium text-muted">Confirmed &amp; active</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground sm:text-[32px]">
              {activeOrConfirmedBookings}
            </span>
            <span className="text-xs tabular-nums text-muted">{approvedShops} approved shops</span>
          </div>
        </div>
      </section>

      {/* Visibility / Approval Banner */}
      {(!isApproved || approvedShops === 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-container p-4 text-xs text-on-warning-container">
          <p>
            {!isApproved
              ? "Your provider account is awaiting admin approval. Shops and vehicles cannot go live until approved."
              : "Create and get at least one rental shop approved to appear in public customer search."}
          </p>
          <Link
            href={!isApproved ? "/provider/application" : "/provider/shops/new"}
            className="font-semibold underline"
          >
            {!isApproved ? "Check application →" : "Create Rental Shop →"}
          </Link>
        </div>
      )}

      {/* Recent Bookings + Fleet Preview Split */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Recent Bookings Table */}
        <section className="rounded-lg border border-border bg-surface lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold text-foreground">Recent bookings</h2>
            <Link
              href="/provider/bookings"
              className="text-xs font-medium text-foreground hover:underline"
            >
              View all →
            </Link>
          </div>

          {recentBookings.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No bookings yet"
                description="Incoming customer booking requests for your shops will appear here."
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {b.vehicles?.title ?? "Vehicle"}
                      </span>
                      <span className="text-xs tabular-nums text-muted">
                        {b.booking_reference}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {b.profiles?.full_name || b.profiles?.email || "Customer"} ·{" "}
                      {formatDateTime(b.start_time)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-sm font-semibold tabular-nums text-foreground">
                      {formatCurrency(b.total_amount, b.currency)}
                    </span>
                    <Badge variant={bookingStatusVariant[b.status]}>{b.status.toUpperCase()}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Fleet Preview */}
        <section className="rounded-lg border border-border bg-surface lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold text-foreground">Fleet overview</h2>
            <Link
              href="/provider/vehicles"
              className="text-xs font-medium text-foreground hover:underline"
            >
              Manage all →
            </Link>
          </div>

          {fleetPreview.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No vehicles added"
                description="Add vehicles to your approved shop to start receiving bookings."
                action={
                  isApproved ? (
                    <Link href="/provider/vehicles/new">
                      <Button variant="accent" size="sm">
                        + Add Vehicle
                      </Button>
                    </Link>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {fleetPreview.map((v) => {
                const img =
                  v.vehicle_images?.find((i) => i.is_primary) ?? v.vehicle_images?.[0];
                return (
                  <Link
                    key={v.id}
                    href={`/provider/vehicles/${v.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 transition-colors duration-[120ms] hover:bg-surface-low"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {img?.public_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={img.public_url}
                          alt={v.title}
                          className="h-12 w-16 shrink-0 rounded-[4px] border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface-low text-[10px] text-muted">
                          No photo
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{v.title}</p>
                        <p className="truncate text-xs text-muted">
                          {v.rental_shops?.name ?? "Shop"} · {v.unit_identifier}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="block text-xs font-semibold tabular-nums text-foreground">
                        {formatCurrency(v.daily_rate, v.currency)}/d
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            v.is_active && !v.is_moderated_disabled ? "bg-success" : "bg-outline"
                          }`}
                        />
                        {v.is_active && !v.is_moderated_disabled ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
