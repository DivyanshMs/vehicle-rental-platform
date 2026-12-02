"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { siteConfig } from "@/config/site";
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
  { label: "Mumbai (Bandra)", lat: 19.0596, lng: 72.8295 },
  { label: "Delhi (Connaught Place)", lat: 28.6315, lng: 77.2167 },
  { label: "Hyderabad (HITEC City)", lat: 17.4435, lng: 78.3772 },
  { label: "Pune (Koregaon Park)", lat: 18.5362, lng: 73.894 },
];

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
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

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

  return (
    <div className="space-y-6">
      {/* Search & Filter Controls */}
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={handleSearchSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleUseGeolocation}>
                  Use Current Location
                </Button>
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
                  className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-foreground"
                >
                  <option value="" disabled>
                    Select City Manually...
                  </option>
                  {MANUAL_CITY_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.label}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="radius-select" className="text-xs font-medium text-muted">
                  Radius:
                </label>
                <select
                  id="radius-select"
                  value={radiusKm}
                  onChange={(e) => {
                    const nextR = Number(e.target.value);
                    setRadiusKm(nextR);
                    fetchNearby(lat, lng, nextR);
                  }}
                  className="h-9 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground"
                >
                  {siteConfig.radiusOptionsKm.map((r) => (
                    <option key={r} value={r}>
                      {r} km
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {geoNotice && (
              <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                {geoNotice}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Input
                label="Latitude"
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
              />
              <Input
                label="Longitude"
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(Number(e.target.value))}
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="cat-filter" className="text-sm font-medium text-foreground">
                  Category
                </label>
                <select
                  id="cat-filter"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                >
                  <option value="">All Categories</option>
                  {VEHICLE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Min Daily (₹)"
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="0"
              />
              <Input
                label="Max Daily (₹)"
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Any"
              />
              <div className="flex items-end">
                <Button type="submit" className="w-full" isLoading={isLoading}>
                  Search
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Pickup Date & Time (Optional)"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <Input
                label="Return Date & Time (Optional)"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
              <label className="flex items-center gap-2 pt-6 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={deliveryOnly}
                  onChange={(e) => setDeliveryOnly(e.target.checked)}
                />
                Delivery available only
              </label>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-danger">
          {error}
        </p>
      )}

      {/* Mobile List/Map Toggle */}
      <div className="flex items-center justify-between lg:hidden">
        <span className="text-sm font-medium text-muted">
          {shops.length} shop(s) within {radiusKm} km
        </span>
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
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

      {/* Responsive Split View */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div
          className={`space-y-4 lg:col-span-7 ${
            mobileView === "map" ? "hidden lg:block" : "block"
          }`}
        >
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-xl border border-border bg-surface-muted"
                />
              ))}
            </div>
          ) : shops.length === 0 ? (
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
                </div>
              }
            />
          ) : (
            shops.map((shop) => (
              <Card key={shop.shop_id}>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle>
                      <Link href={`/shops/${shop.shop_id}`} className="hover:underline">
                        {shop.shop_name}
                      </Link>
                    </CardTitle>
                    <CardDescription>
                      {shop.city} · {formatDistanceKm(shop.distance_km)}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="info">{shop.available_vehicle_count} available</Badge>
                    <Badge variant={shop.delivery_enabled ? "success" : "default"}>
                      {shop.delivery_enabled
                        ? `Delivery ₹${shop.delivery_fee}`
                        : "Pickup Only"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  {shop.vehicles.map((v) => {
                    const img =
                      v.vehicle_images?.find((i) => i.is_primary) ?? v.vehicle_images?.[0];
                    return (
                      <Link
                        key={v.id}
                        href={`/vehicles/${v.id}`}
                        className="flex gap-3 rounded-lg border border-border p-2.5 transition-colors hover:bg-surface-muted/60"
                      >
                        {img ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={img.public_url}
                            alt={v.title}
                            className="h-16 w-20 shrink-0 rounded-md object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-md bg-surface-muted text-[10px] text-muted">
                            No photo
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">{v.title}</p>
                          <p className="text-xs text-muted">
                            {v.category} · {v.transmission} · {v.seating_capacity} seats
                          </p>
                          <p className="mt-1 text-xs font-bold text-primary">
                            {formatCurrency(v.daily_rate, v.currency)} / day
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div
          className={`lg:col-span-5 ${
            mobileView === "list" ? "hidden lg:block" : "block"
          }`}
        >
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
          <p className="mt-2 text-xs text-muted">
            Click anywhere on the map to move the search center.
          </p>
        </div>
      </div>
    </div>
  );
}
