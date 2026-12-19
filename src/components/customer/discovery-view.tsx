"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/cn";
import { formatCurrency, formatDistanceKm } from "@/lib/format";
import { VEHICLE_CATEGORIES } from "@/lib/validation/vehicle";
import { ShopDiscoveryMap } from "./shop-discovery-map";

interface DiscoveredVehicle {
  id: string;
  shop_id: string;
  title: string;
  category: string;
  make: string;
  model: string;
  year: number;
  transmission: string;
  fuel_type: string;
  seating_capacity: number;
  hourly_rate: number | null;
  daily_rate: number;
  currency: string;
  vehicle_images: Array<{ id: string; public_url: string; is_primary: boolean }>;
}

interface DiscoveredShop {
  shop_id: string;
  shop_name: string;
  city: string;
  latitude: number;
  longitude: number;
  delivery_enabled: boolean;
  delivery_fee: number;
  distance_km: number;
  available_vehicle_count: number;
  vehicles: DiscoveredVehicle[];
}

const MANUAL_CITY_PRESETS = [
  { label: "Bengaluru (MG Road)", lat: 12.9716, lng: 77.5946 },
  { label: "Dehradun (Clock Tower)", lat: 30.3165, lng: 78.0322 },
  { label: "Mumbai (Bandra)", lat: 19.0596, lng: 72.8295 },
  { label: "Delhi (Connaught Place)", lat: 28.6315, lng: 77.2167 },
  { label: "Hyderabad (HITEC City)", lat: 17.4435, lng: 78.3772 },
  { label: "Pune (Koregaon Park)", lat: 18.5362, lng: 73.894 },
];

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function DiscoveryView() {
  const searchParams = useSearchParams();

  const initialLat = Number(searchParams.get("lat") ?? 12.9716);
  const initialLng = Number(searchParams.get("lng") ?? 77.5946);
  const initialRadius = Number(searchParams.get("radius_km") ?? siteConfig.defaultRadiusKm);

  const [lat, setLat] = useState(Number.isFinite(initialLat) ? initialLat : 12.9716);
  const [lng, setLng] = useState(Number.isFinite(initialLng) ? initialLng : 77.5946);
  const [radiusKm, setRadiusKm] = useState(
    Number.isFinite(initialRadius) ? initialRadius : siteConfig.defaultRadiusKm
  );
  const [category, setCategory] = useState(searchParams.get("category") ?? "");
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [startTime, setStartTime] = useState(() =>
    toDatetimeLocalValue(searchParams.get("start_time"))
  );
  const [endTime, setEndTime] = useState(() =>
    toDatetimeLocalValue(searchParams.get("end_time"))
  );
  const [showCoords, setShowCoords] = useState(false);

  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shops, setShops] = useState<DiscoveredShop[]>([]);

  const fetchNearby = useCallback(
    async (
      targetLat: number,
      targetLng: number,
      targetRadius: number,
      opts?: {
        category?: string;
        deliveryOnly?: boolean;
        minPrice?: string;
        maxPrice?: string;
        startTime?: string;
        endTime?: string;
      }
    ) => {
      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          lat: String(targetLat),
          lng: String(targetLng),
          radius_km: String(targetRadius),
        });

        const cat = opts?.category ?? category;
        const deliv = opts?.deliveryOnly ?? deliveryOnly;
        const minP = opts?.minPrice ?? minPrice;
        const maxP = opts?.maxPrice ?? maxPrice;
        const sTime = opts?.startTime ?? startTime;
        const eTime = opts?.endTime ?? endTime;

        if (cat) params.set("category", cat);
        if (deliv) params.set("delivery_only", "true");
        if (minP) params.set("min_price", minP);
        if (maxP) params.set("max_price", maxP);
        if (sTime && eTime) {
          params.set("start_time", new Date(sTime).toISOString());
          params.set("end_time", new Date(eTime).toISOString());
        } else if (sTime || eTime) {
          setError("Please select both pickup and return date/time.");
          setIsLoading(false);
          return;
        }

        const res = await fetch(`/api/shops/search?${params.toString()}`);
        const data = (await res.json()) as {
          shops?: DiscoveredShop[];
          error?: { message?: string };
        };

        if (!res.ok) {
          setError(data.error?.message ?? "Failed to search nearby shops.");
          setShops([]);
          return;
        }

        setShops(data.shops ?? []);
      } finally {
        setIsLoading(false);
      }
    },
    [category, deliveryOnly, minPrice, maxPrice, startTime, endTime]
  );

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      lat: String(initialLat),
      lng: String(initialLng),
      radius_km: String(initialRadius),
    });
    if (category) params.set("category", category);
    if (startTime && endTime) {
      params.set("start_time", new Date(startTime).toISOString());
      params.set("end_time", new Date(endTime).toISOString());
    }

    fetch(`/api/shops/search?${params.toString()}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          shops?: DiscoveredShop[];
          error?: { message?: string };
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error?.message ?? "Failed to search nearby shops.");
          setShops([]);
        } else {
          setShops(data.shops ?? []);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Initial load only; subsequent searches are triggered by user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleUseGeolocation() {
    setGeoNotice(null);
    if (!navigator.geolocation) {
      setGeoNotice("Browser geolocation is not supported. Please select a location manually.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        fetchNearby(nextLat, nextLng, radiusKm);
      },
      () => {
        setGeoNotice(
          "Location permission was denied or unavailable. Choose a city preset, enter coordinates, or click on the map."
        );
      }
    );
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    fetchNearby(lat, lng, radiusKm);
  }

  const flattenedVehicles = shops.flatMap((shop) =>
    shop.vehicles.map((vehicle) => ({ shop, vehicle }))
  );

  return (
    <div className="space-y-5">
      {/* Compact RENT&GO Search & Filter Bar */}
      <div className="rounded-lg border border-border bg-surface p-3 sm:p-4">
        <form onSubmit={handleSearchSubmit} className="space-y-3">
          {/* Primary Segmented Row */}
          <div className="grid grid-cols-1 items-stretch gap-2 lg:grid-cols-12">
            <div className="flex items-center gap-2 rounded-[6px] border border-border bg-background px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 lg:col-span-4">
              <div className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-muted">Location</span>
                <select
                  aria-label="Manual city location"
                  onChange={(e) => {
                    const preset = MANUAL_CITY_PRESETS.find((p) => p.label === e.target.value);
                    if (preset) {
                      setLat(preset.lat);
                      setLng(preset.lng);
                      setGeoNotice(null);
                      fetchNearby(preset.lat, preset.lng, radiusKm);
                    }
                  }}
                  defaultValue=""
                  className="w-full border-0 bg-transparent p-0 text-sm font-medium text-foreground focus:outline-none"
                >
                  <option value="" disabled>
                    Select city preset...
                  </option>
                  {MANUAL_CITY_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.label}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleUseGeolocation}
                className="shrink-0 rounded-[4px] border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground transition-colors duration-[120ms] hover:border-primary"
              >
                Use Current Location
              </button>
            </div>

            <label className="flex cursor-pointer items-center rounded-[6px] border border-border bg-background px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 lg:col-span-3">
              <div className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-muted">Pickup date &amp; time</span>
                <input
                  type="datetime-local"
                  aria-label="Pickup Date & Time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full border-0 bg-transparent p-0 text-xs tabular-nums text-foreground focus:outline-none"
                />
              </div>
            </label>

            <label className="flex cursor-pointer items-center rounded-[6px] border border-border bg-background px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 lg:col-span-3">
              <div className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-muted">Return date &amp; time</span>
                <input
                  type="datetime-local"
                  aria-label="Return Date & Time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full border-0 bg-transparent p-0 text-xs tabular-nums text-foreground focus:outline-none"
                />
              </div>
            </label>

            <Button
              type="submit"
              variant="accent"
              className="h-auto min-h-10 w-full lg:col-span-2"
              isLoading={isLoading}
            >
              Search
            </Button>
          </div>

          {/* Category Chips + Secondary Filters Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Vehicle category filter">
              <button
                type="button"
                onClick={() => {
                  setCategory("");
                  fetchNearby(lat, lng, radiusKm, { category: "" });
                }}
                className={cn(
                  "rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors duration-[120ms]",
                  category === ""
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:bg-surface-muted hover:text-foreground"
                )}
              >
                All
              </button>
              {VEHICLE_CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => {
                    setCategory(c.value);
                    fetchNearby(lat, lng, radiusKm, { category: c.value });
                  }}
                  className={cn(
                    "rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors duration-[120ms]",
                    category === c.value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted hover:bg-surface-muted hover:text-foreground"
                  )}
                >
                  {c.label.split(" ")[0]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-muted">
                <span>Radius</span>
                <select
                  id="radius-select"
                  value={radiusKm}
                  onChange={(e) => {
                    const nextR = Number(e.target.value);
                    setRadiusKm(nextR);
                    fetchNearby(lat, lng, nextR);
                  }}
                  className="h-8 rounded-[6px] border border-border bg-surface px-2 py-0 text-xs font-medium leading-8 tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {siteConfig.radiusOptionsKm.map((r) => (
                    <option key={r} value={r}>
                      {r} km
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-muted">
                <span>Min ₹</span>
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="0"
                  aria-label="Minimum daily rate"
                  className="h-8 w-20 rounded-[6px] border border-border bg-surface px-2 text-xs tabular-nums text-foreground"
                />
              </label>

              <label className="flex items-center gap-1.5 text-muted">
                <span>Max ₹</span>
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Any"
                  aria-label="Maximum daily rate"
                  className="h-8 w-20 rounded-[6px] border border-border bg-surface px-2 text-xs tabular-nums text-foreground"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={deliveryOnly}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setDeliveryOnly(next);
                    fetchNearby(lat, lng, radiusKm, { deliveryOnly: next });
                  }}
                />
                <span>Delivery only</span>
              </label>

              <button
                type="button"
                onClick={() => setShowCoords((v) => !v)}
                className="text-xs font-medium text-muted underline hover:text-foreground"
              >
                {showCoords ? "Hide coords" : "Coordinates"}
              </button>
            </div>
          </div>

          {showCoords && (
            <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 sm:max-w-md">
              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>Latitude</span>
                <input
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                  className="h-9 rounded-[6px] border border-border bg-surface px-2.5 text-xs tabular-nums text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>Longitude</span>
                <input
                  type="number"
                  step="any"
                  value={lng}
                  onChange={(e) => setLng(Number(e.target.value))}
                  className="h-9 rounded-[6px] border border-border bg-surface px-2.5 text-xs tabular-nums text-foreground"
                />
              </label>
            </div>
          )}
        </form>
      </div>

      {geoNotice && (
        <p
          role="status"
          className="rounded-lg border border-warning/30 bg-warning-container p-3 text-xs text-on-warning-container"
        >
          {geoNotice}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-container p-3 text-sm text-on-danger-container"
        >
          {error}
        </p>
      )}

      {/* Results Summary Bar + Mobile List/Map Toggle */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium tabular-nums text-muted">
          {flattenedVehicles.length} {flattenedVehicles.length === 1 ? "vehicle" : "vehicles"} ·{" "}
          {shops.length} {shops.length === 1 ? "shop" : "shops"} within {radiusKm} km
        </p>
        <div className="inline-flex rounded-[6px] border border-border bg-surface p-0.5 lg:hidden">
          <Button
            type="button"
            variant={mobileView === "list" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setMobileView("list")}
          >
            List
          </Button>
          <Button
            type="button"
            variant={mobileView === "map" ? "primary" : "ghost"}
            size="sm"
            onClick={() => setMobileView("map")}
          >
            Map
          </Button>
        </div>
      </div>

      {/* Responsive Split View: 7-col Results + 5-col Sticky Map */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div
          className={cn(
            "space-y-3 lg:col-span-7",
            mobileView === "map" ? "hidden lg:block" : "block"
          )}
        >
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-lg border border-border bg-surface"
                />
              ))}
            </div>
          ) : flattenedVehicles.length === 0 ? (
            <EmptyState
              title={`No available shops found within ${radiusKm} km`}
              description="Try expanding your search radius, clearing filters, or selecting a different location on the map."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {radiusKm < 25 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRadiusKm(25);
                        fetchNearby(lat, lng, 25);
                      }}
                    >
                      Expand to 25 km
                    </Button>
                  )}
                  {radiusKm < 50 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRadiusKm(50);
                        fetchNearby(lat, lng, 50);
                      }}
                    >
                      Expand to 50 km
                    </Button>
                  )}
                  {(category || deliveryOnly || minPrice || maxPrice) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setCategory("");
                        setDeliveryOnly(false);
                        setMinPrice("");
                        setMaxPrice("");
                        fetchNearby(lat, lng, radiusKm, {
                          category: "",
                          deliveryOnly: false,
                          minPrice: "",
                          maxPrice: "",
                        });
                      }}
                    >
                      Clear filters
                    </Button>
                  )}
                </div>
              }
            />
          ) : (
            flattenedVehicles.map(({ shop, vehicle }) => {
              const img =
                vehicle.vehicle_images?.find((i) => i.is_primary) ?? vehicle.vehicle_images?.[0];
              return (
                <article
                  key={vehicle.id}
                  className="grid grid-cols-1 items-center gap-4 rounded-lg border border-border bg-surface p-4 transition-colors duration-[120ms] hover:border-primary sm:grid-cols-12"
                >
                  {/* Thumbnail */}
                  <Link
                    href={`/vehicles/${vehicle.id}`}
                    className="relative aspect-video w-full overflow-hidden rounded-[4px] border border-border bg-surface-low sm:col-span-4"
                  >
                    {img?.public_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={img.public_url}
                        alt={vehicle.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-muted">
                        No photo
                      </div>
                    )}
                  </Link>

                  {/* Details */}
                  <div className="flex min-w-0 flex-col gap-1 sm:col-span-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-border bg-surface-low px-2 py-0.5 text-xs font-medium text-foreground">
                        <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                        Available
                      </span>
                      <span className="text-xs capitalize text-muted">
                        {vehicle.category} · {vehicle.transmission} · {vehicle.seating_capacity}{" "}
                        seats
                      </span>
                    </div>

                    <h2 className="truncate text-base font-semibold text-foreground">
                      <Link href={`/vehicles/${vehicle.id}`} className="hover:underline">
                        {vehicle.title}
                      </Link>
                    </h2>

                    <p className="truncate text-xs text-muted">
                      <Link
                        href={`/shops/${shop.shop_id}`}
                        className="font-medium text-foreground hover:underline"
                      >
                        {shop.shop_name}
                      </Link>{" "}
                      ({shop.city}) ·{" "}
                      <span className="font-medium tabular-nums text-foreground">
                        {formatDistanceKm(shop.distance_km)}
                      </span>
                    </p>

                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      {shop.delivery_enabled ? (
                        <Badge variant="accent">
                          Delivery {formatCurrency(shop.delivery_fee, vehicle.currency)}
                        </Badge>
                      ) : (
                        <Badge variant="default">Pickup Only</Badge>
                      )}
                    </div>
                  </div>

                  {/* Price & Action */}
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3 sm:col-span-3 sm:h-full sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <div className="sm:text-right">
                      <span className="text-lg font-semibold tabular-nums text-foreground">
                        {formatCurrency(vehicle.daily_rate, vehicle.currency)}
                      </span>
                      <span className="text-xs text-muted"> / day</span>
                      {vehicle.hourly_rate !== null && (
                        <p className="text-xs tabular-nums text-muted">
                          {formatCurrency(vehicle.hourly_rate, vehicle.currency)} / hr
                        </p>
                      )}
                    </div>

                    <Link href={`/vehicles/${vehicle.id}`}>
                      <Button variant="primary" size="sm">
                        View &amp; Book
                      </Button>
                    </Link>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Sticky Interactive Map */}
        <div
          className={cn(
            "lg:sticky lg:top-20 lg:col-span-5",
            mobileView === "list" ? "hidden lg:block" : "block"
          )}
        >
          <div className="rounded-lg border border-border bg-surface p-2">
            <ShopDiscoveryMap
              lat={lat}
              lng={lng}
              radiusKm={radiusKm}
              shops={shops}
              onSelectLocation={(nextLat, nextLng) => {
                setLat(nextLat);
                setLng(nextLng);
                fetchNearby(nextLat, nextLng, radiusKm);
              }}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            Click anywhere on the map to move the search center.
          </p>
        </div>
      </div>
    </div>
  );
}
