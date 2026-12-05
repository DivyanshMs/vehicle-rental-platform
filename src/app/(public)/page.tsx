import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomeSearchBar } from "@/components/customer/home-search-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDefaultPortalForRole, getPortalLabelForRole } from "@/lib/auth/guards";
import { getPageAuthContext } from "@/lib/auth/session";
import { formatCurrency } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface ShowcaseVehicle {
  id: string;
  title: string;
  category: string;
  make: string;
  model: string;
  year: number;
  transmission: string;
  fuel_type: string;
  daily_rate: number;
  currency: string;
  vehicle_images: Array<{ id: string; public_url: string; is_primary: boolean }>;
  rental_shops: {
    id: string;
    name: string;
    city: string;
    address_line: string;
    delivery_enabled: boolean;
  };
}

interface ShowcaseShop {
  id: string;
  name: string;
  city: string;
  address_line: string;
  delivery_enabled: boolean;
  availableCount: number;
  categoriesLabel: string;
}

async function HeroPortalStrip() {
  const ctx = await getPageAuthContext();
  if (!ctx) {
    return (
      <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>Have a fleet?</span>
        <Link href="/become-a-provider" className="font-semibold text-foreground hover:underline">
          Register as a provider
        </Link>
        <span aria-hidden="true">·</span>
        <Link href="/login" className="font-semibold text-foreground hover:underline">
          Sign in to manage bookings
        </Link>
      </div>
    );
  }

  const portalHref = getDefaultPortalForRole(ctx.profile.role);
  const portalLabel = getPortalLabelForRole(ctx.profile.role);

  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <Link href={portalHref}>
        <Button variant="outline" size="sm">
          Go to {portalLabel}
        </Button>
      </Link>
      <span className="text-xs text-muted">
        Signed in as <strong className="font-medium text-foreground">{ctx.profile.full_name || ctx.email}</strong>
      </span>
    </div>
  );
}

function HomeShowcaseSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6 lg:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-56 animate-pulse rounded-lg border border-border bg-surface lg:col-span-7" />
        <div className="h-56 animate-pulse rounded-lg border border-border bg-surface lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-64 animate-pulse rounded-lg border border-border bg-surface" />
        ))}
      </div>
    </div>
  );
}

async function HomeMarketplaceShowcase() {
  await connection();
  const supabase = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const { data: vehiclesData, error: vehiclesError } = await supabase
    .from("vehicles")
    .select(
      "id, title, category, make, model, year, transmission, fuel_type, daily_rate, currency, vehicle_images(id, public_url, is_primary), rental_shops!inner(id, name, city, address_line, delivery_enabled, verification_status, is_active, providers!inner(verification_status, is_suspended))"
    )
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .eq("rental_shops.verification_status", "approved")
    .eq("rental_shops.is_active", true)
    .eq("rental_shops.providers.verification_status", "approved")
    .eq("rental_shops.providers.is_suspended", false)
    .order("created_at", { ascending: false })
    .limit(24)
    .returns<ShowcaseVehicle[]>();

  if (vehiclesError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-6">
        <div role="alert" className="rounded-lg border border-danger/30 bg-danger-container p-4 text-sm text-on-danger-container">
          Unable to load live marketplace inventory right now. Please try{" "}
          <Link href="/search" className="font-semibold underline">
            searching nearby vehicles
          </Link>
          .
        </div>
      </div>
    );
  }

  const rawVehicles = vehiclesData ?? [];
  let availableVehicles = rawVehicles;

  if (rawVehicles.length > 0) {
    const ids = rawVehicles.map((v) => v.id);
    const [{ data: activeBookings }, { data: activeBlocks }] = await Promise.all([
      supabase
        .from("bookings")
        .select("vehicle_id")
        .in("vehicle_id", ids)
        .in("status", ["pending", "confirmed", "out_for_delivery", "active"])
        .lte("start_time", nowIso)
        .gt("end_time", nowIso),
      supabase
        .from("vehicle_blocks")
        .select("vehicle_id")
        .in("vehicle_id", ids)
        .lte("start_time", nowIso)
        .gt("end_time", nowIso),
    ]);

    const busyIds = new Set<string>([
      ...(activeBookings ?? []).map((b: { vehicle_id: string }) => b.vehicle_id),
      ...(activeBlocks ?? []).map((b: { vehicle_id: string }) => b.vehicle_id),
    ]);
    availableVehicles = rawVehicles.filter((v) => !busyIds.has(v.id));
  }

  // Category aggregations from live inventory
  const summarizeCategory = (cats: string[]) => {
    const matches = availableVehicles.filter((v) => cats.includes(v.category));
    const minRate =
      matches.length > 0 ? Math.min(...matches.map((v) => Number(v.daily_rate))) : null;
    return { count: matches.length, minRate };
  };

  const scooterStats = summarizeCategory(["scooter"]);
  const motorcycleStats = summarizeCategory(["motorcycle"]);
  const carStats = summarizeCategory(["car", "suv", "van"]);

  // Group featured shops from available vehicles
  const shopMap = new Map<string, ShowcaseShop & { cats: Set<string> }>();
  for (const v of availableVehicles) {
    const existing = shopMap.get(v.rental_shops.id);
    if (existing) {
      existing.availableCount += 1;
      existing.cats.add(v.category);
      existing.categoriesLabel = Array.from(existing.cats).join(", ");
    } else {
      shopMap.set(v.rental_shops.id, {
        id: v.rental_shops.id,
        name: v.rental_shops.name,
        city: v.rental_shops.city,
        address_line: v.rental_shops.address_line,
        delivery_enabled: v.rental_shops.delivery_enabled,
        availableCount: 1,
        categoriesLabel: v.category,
        cats: new Set([v.category]),
      });
    }
  }
  const featuredShops = Array.from(shopMap.values()).slice(0, 4);
  const featuredVehicles = availableVehicles.slice(0, 4);

  return (
    <>
      {/* Section 2: Browse by vehicle type */}
      <section id="explore" className="py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-6">
          <div className="mb-6 flex items-baseline justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-[-0.3px] text-foreground">
              Browse by vehicle type
            </h2>
            <Link
              href="/search"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-foreground hover:underline"
            >
              <span>View all {availableVehicles.length} available</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Featured Category: Scooters */}
            <Link
              href="/search?category=scooter"
              className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-5 transition-colors duration-[120ms] hover:border-primary lg:col-span-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Badge variant="accent">Urban favourite</Badge>
                  <h3 className="mt-3 text-xl font-semibold tracking-[-0.2px] text-foreground">
                    Scooters
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    Agile city commuters with easy parking, storage, and instant shop pickup.
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="block text-base font-semibold tabular-nums text-foreground">
                    {scooterStats.minRate !== null
                      ? `From ${formatCurrency(scooterStats.minRate)}/d`
                      : "Explore"}
                  </span>
                  <span className="text-xs tabular-nums text-muted">
                    {scooterStats.count} available
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 text-[13px] font-medium text-foreground">
                <span>Browse scooters near you</span>
                <span aria-hidden="true">→</span>
              </div>
            </Link>

            {/* Stacked Motorcycles & Cars */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              <Link
                href="/search?category=motorcycle"
                className="flex flex-1 items-center justify-between gap-4 rounded-lg border border-border bg-surface p-5 transition-colors duration-[120ms] hover:border-primary"
              >
                <div>
                  <h3 className="text-base font-semibold text-foreground">Motorcycles</h3>
                  <p className="mt-0.5 text-sm text-muted">
                    Commuter bikes &amp; touring motorcycles
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-foreground">
                    {motorcycleStats.minRate !== null
                      ? `From ${formatCurrency(motorcycleStats.minRate)}/d`
                      : "Explore"}
                  </span>
                  <span className="text-xs tabular-nums text-muted">
                    {motorcycleStats.count} available
                  </span>
                </div>
              </Link>

              <Link
                href="/search?category=car"
                className="flex flex-1 items-center justify-between gap-4 rounded-lg border border-border bg-surface p-5 transition-colors duration-[120ms] hover:border-primary"
              >
                <div>
                  <h3 className="text-base font-semibold text-foreground">Cars &amp; SUVs</h3>
                  <p className="mt-0.5 text-sm text-muted">
                    Hatchbacks, sedans, and family SUVs
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-foreground">
                    {carStats.minRate !== null
                      ? `From ${formatCurrency(carStats.minRate)}/d`
                      : "Explore"}
                  </span>
                  <span className="text-xs tabular-nums text-muted">
                    {carStats.count} available
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Available rentals */}
      <section id="nearby" className="pb-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-6">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.3px] text-foreground">
                Available rentals
              </h2>
              <p className="mt-1 text-sm text-muted">
                Verified vehicles ready to reserve right now
              </p>
            </div>
            <span className="text-[13px] font-medium tabular-nums text-muted">
              Showing {featuredVehicles.length} of {availableVehicles.length}
            </span>
          </div>

          {featuredVehicles.length === 0 ? (
            <EmptyState
              title="No vehicles currently available"
              description="Approved shops have no unbooked vehicles right now. Try searching a specific future date range."
              action={
                <Link href="/search">
                  <Button variant="primary" size="sm">
                    Open search
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredVehicles.map((v) => {
                const primaryImg =
                  v.vehicle_images?.find((img) => img.is_primary) ?? v.vehicle_images?.[0];
                return (
                  <Link
                    key={v.id}
                    href={`/vehicles/${v.id}`}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors duration-[120ms] hover:border-primary"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="relative aspect-video w-full overflow-hidden rounded-[4px] border border-border bg-surface-low">
                        {primaryImg?.public_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={primaryImg.public_url}
                            alt={v.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-muted">
                            No photo uploaded
                          </div>
                        )}
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-[4px] border border-border bg-surface px-2 py-0.5 text-xs font-medium text-foreground">
                          <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                          Available
                        </span>
                      </div>

                      <div>
                        <h3 className="truncate text-base font-semibold text-foreground">{v.title}</h3>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {v.make} {v.model} ({v.year}) · {v.transmission}
                        </p>
                        <p className="mt-1 truncate text-xs text-muted">
                          {v.rental_shops.name} · {v.rental_shops.city}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {formatCurrency(v.daily_rate, v.currency)} / day
                      </span>
                      <span className="text-xs font-medium text-muted">
                        {v.rental_shops.delivery_enabled ? "Pickup & delivery" : "Shop pickup"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Featured local rental shops */}
      <section className="pb-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-6">
          <div className="mb-6 flex items-baseline justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-[-0.3px] text-foreground">
              Featured local rental shops
            </h2>
            <span className="text-xs text-muted">Verified neighborhood providers</span>
          </div>

          {featuredShops.length === 0 ? (
            <EmptyState
              title="No approved shops listed yet"
              description="Approved rental shops will appear here as soon as providers onboard their fleet."
            />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-surface">
              {featuredShops.map((shop) => (
                <div
                  key={shop.id}
                  className="grid grid-cols-1 items-center gap-3 p-5 md:grid-cols-12 md:gap-4"
                >
                  <div className="md:col-span-4">
                    <h3 className="text-base font-semibold text-foreground">{shop.name}</h3>
                    <p className="text-xs text-muted">
                      {shop.address_line} · {shop.city}
                    </p>
                  </div>
                  <div className="md:col-span-4">
                    <span className="text-sm font-medium tabular-nums text-foreground">
                      {shop.availableCount} {shop.availableCount === 1 ? "vehicle" : "vehicles"}{" "}
                      available
                    </span>
                    <p className="text-xs capitalize text-muted">{shop.categoriesLabel}</p>
                  </div>
                  <div className="md:col-span-2">
                    {shop.delivery_enabled ? (
                      <Badge variant="accent">Delivery available</Badge>
                    ) : (
                      <Badge variant="default">Shop pickup</Badge>
                    )}
                  </div>
                  <div className="md:col-span-2 md:text-right">
                    <Link
                      href={`/shops/${shop.id}`}
                      className="text-[13px] font-medium text-foreground hover:underline"
                    >
                      View fleet →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <>
      {/* Section 1: Editorial Hero + Segmented Search Bar */}
      <section id="home" className="relative overflow-hidden border-b border-border bg-surface py-10 lg:py-12">
        <Image
          src="/Images/1hero-bg.webp"
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-[50%_68%] "
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-surface/55 via-surface/50 to-surface/45"
        />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-6">
          <div className="mb-8 max-w-3xl">
            <h1 className="text-[30px] font-bold leading-[36px] tracking-[-0.5px] text-foreground sm:text-[36px] lg:text-[40px] lg:leading-[46px] lg:tracking-[-0.8px]">
              Rent scooters, motorcycles, and cars from local shops nearby.
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-6 text-muted">
              Compare live availability and transparent rates across verified neighborhood rental
              providers. Collect at the shop or request delivery.
            </p>
          </div>

          <HomeSearchBar />

          <Suspense fallback={null}>
            <HeroPortalStrip />
          </Suspense>
        </div>
      </section>

      {/* Sections 2–4: Live Categories, Vehicles & Featured Shops */}
      <Suspense fallback={<HomeShowcaseSkeleton />}>
        <HomeMarketplaceShowcase />
      </Suspense>

      {/* Section 5: How it works */}
      <section id="how-it-works" className="border-t border-border py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-6">
          <h2 className="mb-8 text-2xl font-semibold tracking-[-0.3px] text-foreground">
            How RENT&amp;GO works
          </h2>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="flex flex-col gap-2 border-t-2 border-primary pt-4">
              <span className="text-xs font-medium text-muted">Step 1</span>
              <h3 className="text-base font-semibold text-foreground">Find a vehicle</h3>
              <p className="text-sm text-muted">
                Search by location or GPS within a custom radius to view live vehicles from approved
                local shops.
              </p>
            </div>
            <div className="flex flex-col gap-2 border-t-2 border-primary pt-4">
              <span className="text-xs font-medium text-muted">Step 2</span>
              <h3 className="text-base font-semibold text-foreground">Select rental duration</h3>
              <p className="text-sm text-muted">
                Pick exact pickup and return times with instant server-verified availability and
                transparent rate breakdowns.
              </p>
            </div>
            <div className="flex flex-col gap-2 border-t-2 border-primary pt-4">
              <span className="text-xs font-medium text-muted">Step 3</span>
              <h3 className="text-base font-semibold text-foreground">
                Book and collect or request delivery
              </h3>
              <p className="text-sm text-muted">
                Lock your physical vehicle atomically with zero double-booking and collect at the
                shop or at your doorstep.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Trust Band */}
      <section className="bg-primary py-12 text-primary-foreground">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-6">
          <div className="lg:col-span-4">
            <h2 className="text-2xl font-semibold tracking-[-0.3px] text-primary-foreground">
              Built on local trust and clear terms
            </h2>
            <p className="mt-2 text-sm text-border">
              Every booking is backed by verified shop standards and transparent rate breakdowns.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:col-span-8">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                Verified
              </span>
              <h3 className="text-base font-semibold text-primary-foreground">
                Verified rental providers
              </h3>
              <p className="text-sm text-border">
                Every shop and provider completes document verification before listing vehicles.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                Transparent
              </span>
              <h3 className="text-base font-semibold text-primary-foreground">
                Transparent pricing
              </h3>
              <p className="text-sm text-border">
                Daily rates, hourly rates, and delivery fees are calculated clearly before you book.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                Atomic
              </span>
              <h3 className="text-base font-semibold text-primary-foreground">
                Secure booking process
              </h3>
              <p className="text-sm text-border">
                Physical unit locking prevents overlapping reservations and guarantees your vehicle.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
