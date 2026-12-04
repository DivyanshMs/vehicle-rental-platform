"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { VEHICLE_CATEGORIES } from "@/lib/validation/vehicle";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

export type ProviderVehicleListItem = VehicleRow & {
  rental_shops: Pick<RentalShopRow, "id" | "name" | "city" | "verification_status"> | null;
  vehicle_images: VehicleImageRow[];
};

export function ProviderVehiclesList({
  initialVehicles,
  canAddVehicle,
}: {
  initialVehicles: ProviderVehicleListItem[];
  canAddVehicle: boolean;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [moderationFilter, setModerationFilter] = useState<"all" | "approved" | "disabled">("all");
  const [maintenanceFilter, setMaintenanceFilter] = useState<"all" | "operational" | "in_maintenance">("all");

  const hasFilters =
    search.trim() !== "" ||
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    moderationFilter !== "all" ||
    maintenanceFilter !== "all";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialVehicles.filter((v) => {
      if (
        q &&
        !v.title.toLowerCase().includes(q) &&
        !v.unit_identifier.toLowerCase().includes(q) &&
        !(v.rental_shops?.name ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (categoryFilter !== "all" && v.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === "active" && !v.is_active) return false;
      if (statusFilter === "inactive" && v.is_active) return false;
      if (moderationFilter === "approved" && v.is_moderated_disabled) return false;
      if (moderationFilter === "disabled" && !v.is_moderated_disabled) return false;
      const maint = v.specs?.maintenance_status === "in_maintenance" ? "in_maintenance" : "operational";
      if (maintenanceFilter !== "all" && maint !== maintenanceFilter) return false;
      return true;
    });
  }, [
    initialVehicles,
    search,
    categoryFilter,
    statusFilter,
    moderationFilter,
    maintenanceFilter,
  ]);

  function resetFilters() {
    setSearch("");
    setCategoryFilter("all");
    setStatusFilter("all");
    setModerationFilter("all");
    setMaintenanceFilter("all");
  }

  if (initialVehicles.length === 0) {
    return (
      <EmptyState
        title="No vehicles in inventory"
        description="Add individual physical vehicles to your shops with pricing, specs, and photos."
        action={
          canAddVehicle ? (
            <Link href="/provider/vehicles/new">
              <Button variant="accent">+ Add Vehicle</Button>
            </Link>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Search & Filters Bar */}
      <section
        aria-label="Search and filters"
        className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4"
      >
        <div className="relative min-w-52 flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vehicles by name, unit ID, or shop..."
            aria-label="Search vehicles"
            className="h-9 w-full rounded-[6px] border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 rounded-[6px] border border-border bg-surface px-3 text-xs font-medium text-foreground"
        >
          <option value="all">Category: All</option>
          {VEHICLE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label.split(" ")[0]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by active status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
          className="h-9 rounded-[6px] border border-border bg-surface px-3 text-xs font-medium text-foreground"
        >
          <option value="all">Status: All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        <select
          aria-label="Filter by moderation status"
          value={moderationFilter}
          onChange={(e) => setModerationFilter(e.target.value as "all" | "approved" | "disabled")}
          className="h-9 rounded-[6px] border border-border bg-surface px-3 text-xs font-medium text-foreground"
        >
          <option value="all">Moderation: All</option>
          <option value="approved">Approved</option>
          <option value="disabled">Moderated</option>
        </select>

        <select
          aria-label="Filter by maintenance status"
          value={maintenanceFilter}
          onChange={(e) =>
            setMaintenanceFilter(e.target.value as "all" | "operational" | "in_maintenance")
          }
          className="h-9 rounded-[6px] border border-border bg-surface px-3 text-xs font-medium text-foreground"
        >
          <option value="all">Maintenance: All</option>
          <option value="operational">Operational</option>
          <option value="in_maintenance">In Maintenance</option>
        </select>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title="No vehicles match your filters"
          description="Try clearing one or more search filters to view your full inventory."
          action={
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Inventory Table */}
          <section className="hidden overflow-hidden rounded-lg border border-border bg-surface lg:block">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <span className="text-[13px] font-medium tabular-nums text-muted">
                Showing {filtered.length} of {initialVehicles.length}{" "}
                {initialVehicles.length === 1 ? "vehicle" : "vehicles"}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[13px] font-medium text-foreground underline"
                >
                  Reset filters
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                    <th className="px-4 py-3">Vehicle</th>
                    <th className="px-3 py-3">Shop</th>
                    <th className="px-3 py-3">Rates</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Moderation</th>
                    <th className="px-3 py-3">Maintenance</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((vehicle) => {
                    const primaryImg =
                      vehicle.vehicle_images.find((i) => i.is_primary) ?? vehicle.vehicle_images[0];
                    const inMaintenance = vehicle.specs?.maintenance_status === "in_maintenance";
                    return (
                      <tr
                        key={vehicle.id}
                        className="transition-colors duration-[120ms] hover:bg-surface-low/60"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {primaryImg?.public_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={primaryImg.public_url}
                                alt={vehicle.title}
                                className="h-12 w-16 shrink-0 rounded-[4px] border border-border object-cover"
                              />
                            ) : (
                              <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface-low text-[10px] text-muted">
                                No photo
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-foreground">
                                {vehicle.title}
                              </p>
                              <p className="truncate text-xs capitalize text-muted">
                                {vehicle.category} · {vehicle.unit_identifier}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-muted">
                          {vehicle.rental_shops?.name ?? "Shop"}
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-[13px] font-medium tabular-nums text-foreground">
                            {formatCurrency(vehicle.daily_rate, vehicle.currency)} / day
                          </p>
                          {vehicle.hourly_rate !== null && (
                            <p className="text-xs tabular-nums text-muted">
                              {formatCurrency(vehicle.hourly_rate, vehicle.currency)} / hr
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant={vehicle.is_active ? "success" : "default"}>
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                vehicle.is_active ? "bg-success" : "bg-outline"
                              }`}
                            />
                            {vehicle.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          {vehicle.is_moderated_disabled ? (
                            <Badge variant="danger">Disabled</Badge>
                          ) : (
                            <Badge variant="info">Approved</Badge>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {inMaintenance ? (
                            <Badge variant="warning">In Maintenance</Badge>
                          ) : (
                            <span className="text-xs text-muted">Operational</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link href={`/provider/vehicles/${vehicle.id}`}>
                              <Button variant="primary" size="sm">
                                Manage
                              </Button>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile Compact Vehicle Cards */}
          <section className="space-y-3 lg:hidden">
            <div className="flex items-center justify-between text-xs font-medium tabular-nums text-muted">
              <span>
                Showing {filtered.length} of {initialVehicles.length} vehicles
              </span>
              {hasFilters && (
                <button type="button" onClick={resetFilters} className="text-foreground underline">
                  Reset
                </button>
              )}
            </div>

            {filtered.map((vehicle) => {
              const primaryImg =
                vehicle.vehicle_images.find((i) => i.is_primary) ?? vehicle.vehicle_images[0];
              const inMaintenance = vehicle.specs?.maintenance_status === "in_maintenance";
              return (
                <article
                  key={vehicle.id}
                  className="space-y-3 rounded-lg border border-border bg-surface p-3.5"
                >
                  <div className="flex items-start gap-3">
                    {primaryImg?.public_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={primaryImg.public_url}
                        alt={vehicle.title}
                        className="h-16 w-24 shrink-0 rounded-[4px] border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface-low text-[10px] text-muted">
                        No photo
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="truncate text-sm font-semibold text-foreground">
                          {vehicle.title}
                        </h2>
                        <Badge variant={vehicle.is_active ? "success" : "default"}>
                          {vehicle.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs capitalize text-muted">
                        {vehicle.category} · {vehicle.unit_identifier}
                      </p>
                      <p className="mt-1 text-xs font-semibold tabular-nums text-foreground">
                        {formatCurrency(vehicle.daily_rate, vehicle.currency)} / day
                        {vehicle.hourly_rate !== null
                          ? ` · ${formatCurrency(vehicle.hourly_rate, vehicle.currency)} / hr`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span>{vehicle.rental_shops?.name ?? "Shop"}</span>
                      {inMaintenance && <Badge variant="warning">Maintenance</Badge>}
                      {vehicle.is_moderated_disabled && <Badge variant="danger">Moderated</Badge>}
                    </div>
                    <Link href={`/provider/vehicles/${vehicle.id}`}>
                      <Button variant="primary" size="sm">
                        Manage &amp; Blocks
                      </Button>
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
