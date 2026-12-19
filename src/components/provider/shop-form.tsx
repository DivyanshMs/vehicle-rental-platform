"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LocationPinPicker } from "@/components/shared/location-pin-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_OPERATING_HOURS,
  WEEKDAYS,
  type OperatingHoursMap,
  type WeekdayKey,
} from "@/lib/validation/shop";
import type { RentalShopRow } from "@/types/database";

export interface ShopFormProps {
  mode: "create" | "edit";
  initialShop?: RentalShopRow;
}

export function ShopForm({ mode, initialShop }: ShopFormProps) {
  const router = useRouter();

  const [name, setName] = useState(initialShop?.name ?? "");
  const [description, setDescription] = useState(initialShop?.description ?? "");
  const [phone, setPhone] = useState(initialShop?.phone ?? "");
  const [addressLine, setAddressLine] = useState(initialShop?.address_line ?? "");
  const [city, setCity] = useState(initialShop?.city ?? "");
  const [stateName, setStateName] = useState(initialShop?.state ?? "");
  const [postalCode, setPostalCode] = useState(initialShop?.postal_code ?? "");
  const [country, setCountry] = useState(initialShop?.country ?? "India");
  const [timezone, setTimezone] = useState(initialShop?.timezone ?? "Asia/Kolkata");
  const [latitude, setLatitude] = useState(initialShop?.latitude ?? 12.9716);
  const [longitude, setLongitude] = useState(initialShop?.longitude ?? 77.5946);

  const [operatingHours, setOperatingHours] = useState<OperatingHoursMap>(() => ({
    ...DEFAULT_OPERATING_HOURS,
    ...(initialShop?.operating_hours as Partial<OperatingHoursMap> | undefined),
  }));

  const [deliveryEnabled, setDeliveryEnabled] = useState(initialShop?.delivery_enabled ?? false);
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState(
    initialShop?.delivery_radius_km ? String(initialShop.delivery_radius_km) : "10"
  );
  const [deliveryFee, setDeliveryFee] = useState(
    initialShop?.delivery_fee !== undefined ? String(initialShop.delivery_fee) : "0"
  );
  const [isActive, setIsActive] = useState(initialShop?.is_active ?? true);

  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  function updateDay(key: WeekdayKey, patch: Partial<OperatingHoursMap[WeekdayKey]>) {
    setOperatingHours((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setIsLoading(true);

    try {
      const endpoint =
        mode === "create" ? "/api/provider/shops" : `/api/provider/shops/${initialShop!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          phone,
          address_line: addressLine,
          city,
          state: stateName,
          postal_code: postalCode,
          country,
          timezone,
          latitude,
          longitude,
          operating_hours: operatingHours,
          delivery_enabled: deliveryEnabled,
          delivery_radius_km: deliveryEnabled ? Number(deliveryRadiusKm) : null,
          delivery_fee: deliveryEnabled ? Number(deliveryFee) : 0,
          is_active: isActive,
        }),
      });

      const payload = (await response.json()) as {
        shop?: RentalShopRow;
        error?: { message?: string };
      };

      if (!response.ok || !payload.shop) {
        setError(payload.error?.message ?? "Failed to save shop.");
        return;
      }

      if (mode === "create") {
        router.push(`/provider/shops/${payload.shop.id}`);
        router.refresh();
      } else {
        setSaved(true);
        router.refresh();
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Shop Profile</CardTitle>
          <CardDescription>
            {mode === "create"
              ? "New shops start in pending verification and require administrator approval before appearing publicly."
              : "Update your shop details, address, and operational status."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Shop Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Indiranagar Hub"
            />
            <Input
              label="Shop Phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <Input
            label="Description (Optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Two-wheelers and compact cars near Metro Station"
          />
          <Input
            label="Street Address"
            required
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="City" required value={city} onChange={(e) => setCity(e.target.value)} />
            <Input
              label="State"
              required
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
            />
            <Input
              label="Postal Code"
              required
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
            />
            <Input
              label="Country"
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
          </div>
          <Input
            label="Timezone"
            required
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            helperText="IANA timezone (e.g. Asia/Kolkata)"
          />
          {mode === "edit" && (
            <label className="flex items-center gap-2 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              Shop is active and accepting bookings
            </label>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Location &amp; Coordinates</CardTitle>
          <CardDescription>
            Exact coordinates power PostGIS radius search and distance sorting.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LocationPinPicker
            latitude={latitude}
            longitude={longitude}
            onChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Operating Hours</CardTitle>
          <CardDescription>Configure pickup and delivery hours per day of the week.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {WEEKDAYS.map(({ key, label }) => {
            const day = operatingHours[key];
            return (
              <div
                key={key}
                className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="w-24 text-sm font-medium text-foreground">{label}</span>
                  <label className="flex items-center gap-1.5 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={day.closed}
                      onChange={(e) => updateDay(key, { closed: e.target.checked })}
                    />
                    Closed
                  </label>
                </div>
                {!day.closed && (
                  <div className="flex items-center gap-2 text-xs">
                    <input
                      type="time"
                      value={day.open}
                      onChange={(e) => updateDay(key, { open: e.target.value })}
                      className="rounded-md border border-border bg-surface px-2 py-1 text-foreground"
                    />
                    <span className="text-muted">to</span>
                    <input
                      type="time"
                      value={day.close}
                      onChange={(e) => updateDay(key, { close: e.target.value })}
                      className="rounded-md border border-border bg-surface px-2 py-1 text-foreground"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delivery Settings</CardTitle>
          <CardDescription>
            Enable or disable customer vehicle delivery for this shop.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={deliveryEnabled}
              onChange={(e) => setDeliveryEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            Enable customer delivery for this shop
          </label>
          {deliveryEnabled && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Max Delivery Radius (km)"
                type="number"
                step="0.5"
                min={0.5}
                max={100}
                value={deliveryRadiusKm}
                onChange={(e) => setDeliveryRadiusKm(e.target.value)}
              />
              <Input
                label="Flat Delivery Fee (INR)"
                type="number"
                step="1"
                min={0}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg bg-success-container p-3 text-sm text-on-success-container">
          Shop profile saved successfully.
        </p>
      )}

      <Button type="submit" size="lg" isLoading={isLoading}>
        {mode === "create" ? "Create Rental Shop" : "Save Shop Changes"}
      </Button>
    </form>
  );
}
