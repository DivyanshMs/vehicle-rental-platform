"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  CATEGORY_SPEC_FIELDS,
  VEHICLE_CATEGORIES,
  type MaintenanceStatus,
  type VehicleCategory,
} from "@/lib/validation/vehicle";
import type { RentalShopRow, VehicleRow } from "@/types/database";

export interface VehicleFormProps {
  mode: "create" | "edit";
  shops: Array<Pick<RentalShopRow, "id" | "name" | "city" | "verification_status">>;
  initialVehicle?: VehicleRow;
}

export function VehicleForm({ mode, shops, initialVehicle }: VehicleFormProps) {
  const router = useRouter();
  const initialSpecs = initialVehicle?.specs ?? {};

  const [shopId, setShopId] = useState(initialVehicle?.shop_id ?? shops[0]?.id ?? "");
  const [unitIdentifier, setUnitIdentifier] = useState(initialVehicle?.unit_identifier ?? "");
  const [title, setTitle] = useState(initialVehicle?.title ?? "");
  const [category, setCategory] = useState<VehicleCategory>(
    (initialVehicle?.category as VehicleCategory) ?? "car"
  );
  const [make, setMake] = useState(initialVehicle?.make ?? "");
  const [model, setModel] = useState(initialVehicle?.model ?? "");
  const [year, setYear] = useState(String(initialVehicle?.year ?? 2024));
  const [transmission, setTransmission] = useState(initialVehicle?.transmission ?? "manual");
  const [fuelType, setFuelType] = useState(initialVehicle?.fuel_type ?? "petrol");
  const [seatingCapacity, setSeatingCapacity] = useState(
    String(initialVehicle?.seating_capacity ?? 4)
  );
  const [hourlyRate, setHourlyRate] = useState(
    initialVehicle?.hourly_rate !== null && initialVehicle?.hourly_rate !== undefined
      ? String(initialVehicle.hourly_rate)
      : ""
  );
  const [dailyRate, setDailyRate] = useState(
    initialVehicle ? String(initialVehicle.daily_rate) : "1500"
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    initialSpecs.security_deposit !== undefined ? String(initialSpecs.security_deposit) : "2000"
  );
  const [maintenanceStatus, setMaintenanceStatus] = useState<MaintenanceStatus>(
    initialSpecs.maintenance_status === "in_maintenance" ? "in_maintenance" : "operational"
  );
  const [isActive, setIsActive] = useState(initialVehicle?.is_active ?? true);
  const [customSpecs, setCustomSpecs] = useState<Record<string, unknown>>(initialSpecs);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const specFields = CATEGORY_SPEC_FIELDS[category] ?? [];

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setIsLoading(true);

    try {
      const endpoint =
        mode === "create"
          ? "/api/provider/vehicles"
          : `/api/provider/vehicles/${initialVehicle!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shop_id: shopId,
          unit_identifier: unitIdentifier,
          title,
          category,
          make,
          model,
          year: Number(year),
          transmission,
          fuel_type: fuelType,
          seating_capacity: Number(seatingCapacity),
          hourly_rate: hourlyRate === "" ? null : Number(hourlyRate),
          daily_rate: Number(dailyRate),
          security_deposit: Number(securityDeposit),
          maintenance_status: maintenanceStatus,
          is_active: maintenanceStatus === "in_maintenance" ? false : isActive,
          specs: customSpecs,
        }),
      });

      const data = (await res.json()) as {
        vehicle?: VehicleRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.vehicle) {
        setError(data.error?.message ?? "Failed to save vehicle.");
        return;
      }

      if (mode === "create") {
        router.push(`/provider/vehicles/${data.vehicle.id}`);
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
          <CardTitle>Physical Vehicle Identity</CardTitle>
          <CardDescription>
            Every physical vehicle has its own inventory record assigned to a single shop.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="shop-select" className="text-sm font-medium text-foreground">
                Rental Shop
              </label>
              <select
                id="shop-select"
                required
                value={shopId}
                onChange={(e) => setShopId(e.target.value)}
                className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.city}) — {s.verification_status}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Unit Identifier (License Plate / VIN)"
              required
              value={unitIdentifier}
              onChange={(e) => setUnitIdentifier(e.target.value)}
              placeholder="KA-01-AB-1234"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Listing Title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="2024 Swift VXI"
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="category-select" className="text-sm font-medium text-foreground">
                Category
              </label>
              <select
                id="category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as VehicleCategory)}
                className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
              >
                {VEHICLE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Make" required value={make} onChange={(e) => setMake(e.target.value)} />
            <Input label="Model" required value={model} onChange={(e) => setModel(e.target.value)} />
            <Input
              label="Year"
              type="number"
              min={1950}
              max={2100}
              required
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="transmission-select" className="text-sm font-medium text-foreground">
                Transmission
              </label>
              <select
                id="transmission-select"
                value={transmission}
                onChange={(e) => setTransmission(e.target.value)}
                className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
              >
                <option value="manual">Manual</option>
                <option value="automatic">Automatic</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="fuel-select" className="text-sm font-medium text-foreground">
                Fuel Type
              </label>
              <select
                id="fuel-select"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
                className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
              >
                <option value="petrol">Petrol</option>
                <option value="diesel">Diesel</option>
                <option value="electric">Electric</option>
                <option value="hybrid">Hybrid</option>
                <option value="none">None (Human-powered)</option>
              </select>
            </div>

            <Input
              label="Seating Capacity"
              type="number"
              min={1}
              max={60}
              required
              value={seatingCapacity}
              onChange={(e) => setSeatingCapacity(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {specFields.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Category Specifications</CardTitle>
            <CardDescription>Attributes specific to {category} rentals.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            {specFields.map((field) => {
              const currentValue = customSpecs[field.key];
              if (field.type === "boolean") {
                return (
                  <label key={field.key} className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={Boolean(currentValue)}
                      onChange={(e) =>
                        setCustomSpecs((prev) => ({ ...prev, [field.key]: e.target.checked }))
                      }
                    />
                    {field.label}
                  </label>
                );
              }
              return (
                <Input
                  key={field.key}
                  label={field.label}
                  type={field.type}
                  placeholder={field.placeholder}
                  value={currentValue !== undefined && currentValue !== null ? String(currentValue) : ""}
                  onChange={(e) =>
                    setCustomSpecs((prev) => ({
                      ...prev,
                      [field.key]:
                        field.type === "number" && e.target.value !== ""
                          ? Number(e.target.value)
                          : e.target.value,
                    }))
                  }
                />
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Pricing, Deposit &amp; Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Hourly Rate (INR, Optional)"
              type="number"
              step="1"
              min={0}
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
            />
            <Input
              label="Daily Rate (INR)"
              type="number"
              step="1"
              min={1}
              required
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
            />
            <Input
              label="Security Deposit (INR)"
              type="number"
              step="1"
              min={0}
              value={securityDeposit}
              onChange={(e) => setSecurityDeposit(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="maintenance-select" className="text-sm font-medium text-foreground">
                Maintenance Status
              </label>
              <select
                id="maintenance-select"
                value={maintenanceStatus}
                onChange={(e) => {
                  const next = e.target.value as MaintenanceStatus;
                  setMaintenanceStatus(next);
                  if (next === "in_maintenance") setIsActive(false);
                }}
                className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
              >
                <option value="operational">Operational</option>
                <option value="in_maintenance">In Maintenance (Auto-hides listing)</option>
              </select>
            </div>

            <label className="flex items-center gap-2 pt-6 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                disabled={maintenanceStatus === "in_maintenance"}
                checked={maintenanceStatus === "in_maintenance" ? false : isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Vehicle is active and publicly listable
            </label>
          </div>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg bg-success-container p-3 text-sm text-on-success-container">
          Vehicle details updated successfully.
        </p>
      )}

      <Button type="submit" size="lg" isLoading={isLoading}>
        {mode === "create" ? "Add Physical Vehicle" : "Save Vehicle Changes"}
      </Button>
    </form>
  );
}
