"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface CustomerBookingVehicleImage {
  id: string;
  public_url: string;
  is_primary: boolean | null;
}

export interface CustomerBookingVehicle {
  id: string;
  title: string;
  make: string;
  model: string;
  unit_identifier: string;
  category?: string | null;
  vehicle_images?: CustomerBookingVehicleImage[] | null;
}

export interface CustomerBookingShop {
  id: string;
  name: string;
  city: string;
}

export interface CustomerBookingRecord {
  id: string;
  booking_reference: string;
  status: string;
  start_time: string;
  end_time: string;
  fulfillment_type: string;
  delivery_address: string | null;
  total_amount: number;
  currency: string;
  created_at: string;
  vehicles: CustomerBookingVehicle | CustomerBookingVehicle[] | null;
  rental_shops: CustomerBookingShop | CustomerBookingShop[] | null;
}

type BookingTab = "all" | "upcoming" | "active" | "completed" | "cancelled";

const STATUS_BADGE_MAP: Record<
  string,
  {
    label: string;
    variant: "default" | "success" | "warning" | "danger" | "info" | "accent";
    dotClass: string;
  }
> = {
  pending: { label: "Pending", variant: "warning", dotClass: "bg-warning" },
  confirmed: { label: "Confirmed", variant: "info", dotClass: "bg-primary" },
  out_for_delivery: { label: "Out for Delivery", variant: "accent", dotClass: "bg-accent" },
  active: { label: "Active", variant: "success", dotClass: "bg-success" },
  completed: { label: "Completed", variant: "default", dotClass: "bg-muted" },
  cancelled_by_customer: { label: "Cancelled", variant: "danger", dotClass: "bg-danger" },
  cancelled_by_provider: { label: "Cancelled by shop", variant: "danger", dotClass: "bg-danger" },
  cancelled_by_admin: { label: "Cancelled by admin", variant: "danger", dotClass: "bg-danger" },
  no_show: { label: "No show", variant: "danger", dotClass: "bg-danger" },
  expired: { label: "Expired", variant: "default", dotClass: "bg-muted" },
};

const UPCOMING_STATUSES = new Set(["pending", "confirmed", "out_for_delivery"]);
const ACTIVE_STATUSES = new Set(["active"]);
const COMPLETED_STATUSES = new Set(["completed"]);
const CANCELLED_STATUSES = new Set([
  "cancelled_by_customer",
  "cancelled_by_provider",
  "cancelled_by_admin",
  "no_show",
  "expired",
]);

function matchesTab(status: string, tab: BookingTab): boolean {
  if (tab === "all") return true;
  if (tab === "upcoming") return UPCOMING_STATUSES.has(status);
  if (tab === "active") return ACTIVE_STATUSES.has(status);
  if (tab === "completed") return COMPLETED_STATUSES.has(status);
  return CANCELLED_STATUSES.has(status);
}

function resolveVehicle(
  vehicles: CustomerBookingRecord["vehicles"]
): CustomerBookingVehicle | null {
  if (!vehicles) return null;
  return Array.isArray(vehicles) ? (vehicles[0] ?? null) : vehicles;
}

function resolveShop(
  shops: CustomerBookingRecord["rental_shops"]
): CustomerBookingShop | null {
  if (!shops) return null;
  return Array.isArray(shops) ? (shops[0] ?? null) : shops;
}

function getPrimaryImageUrl(vehicle: CustomerBookingVehicle | null): string | null {
  const images = vehicle?.vehicle_images;
  if (!images || images.length === 0) return null;
  const primary = images.find((img) => img.is_primary);
  return primary?.public_url ?? images[0]?.public_url ?? null;
}

function VehicleThumbnailPlaceholder() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-surface-muted text-muted">
      <svg
        aria-hidden="true"
        className="h-7 w-7 opacity-60"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12"
        />
      </svg>
    </div>
  );
}

/**
 * Interactive customer bookings list with Stitch category tabs and responsive desktop/mobile cards.
 */
export function CustomerBookingsList({
  initialBookings,
}: {
  initialBookings: CustomerBookingRecord[];
}) {
  const [activeTab, setActiveTab] = useState<BookingTab>("all");

  const counts = useMemo(() => {
    const result = {
      all: initialBookings.length,
      upcoming: 0,
      active: 0,
      completed: 0,
      cancelled: 0,
    };

    for (const booking of initialBookings) {
      if (UPCOMING_STATUSES.has(booking.status)) result.upcoming += 1;
      else if (ACTIVE_STATUSES.has(booking.status)) result.active += 1;
      else if (COMPLETED_STATUSES.has(booking.status)) result.completed += 1;
      else if (CANCELLED_STATUSES.has(booking.status)) result.cancelled += 1;
    }

    return result;
  }, [initialBookings]);

  const tabs: { id: BookingTab; label: string; count: number }[] = [
    { id: "all", label: "All", count: counts.all },
    { id: "upcoming", label: "Upcoming", count: counts.upcoming },
    { id: "active", label: "Active rentals", count: counts.active },
    { id: "completed", label: "Completed", count: counts.completed },
    { id: "cancelled", label: "Cancelled", count: counts.cancelled },
  ];

  const filteredBookings = useMemo(
    () => initialBookings.filter((booking) => matchesTab(booking.status, activeTab)),
    [initialBookings, activeTab]
  );

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label ?? "All";

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Filter bookings by status"
        className="flex items-center gap-2 overflow-x-auto border-b border-border pb-3"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-[6px] px-3.5 py-2 text-xs font-semibold transition-colors",
                isSelected
                  ? "bg-accent text-on-accent"
                  : "border border-border bg-surface text-muted hover:bg-surface-low hover:text-foreground md:border-transparent md:bg-transparent"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "tabular-nums text-[11px]",
                  isSelected ? "text-on-accent/80" : "text-muted"
                )}
              >
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {initialBookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="When you reserve a vehicle, your upcoming pickups, active rentals, and past trips will appear here."
          action={
            <Link
              href="/search"
              className="inline-flex h-10 items-center justify-center rounded-[6px] bg-accent px-4 text-sm font-semibold text-on-accent transition-[background-color,border-color,color,filter] duration-[120ms] ease-out hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Browse vehicles
            </Link>
          }
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title={`No ${activeTabLabel.toLowerCase()} bookings`}
          description="There are no reservations in this category right now."
          action={
            <Button variant="outline" size="sm" onClick={() => setActiveTab("all")}>
              Show all bookings
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop horizontal cards */}
          <div className="hidden space-y-4 md:block">
            {filteredBookings.map((booking) => {
              const vehicle = resolveVehicle(booking.vehicles);
              const shop = resolveShop(booking.rental_shops);
              const imageUrl = getPrimaryImageUrl(vehicle);
              const statusMeta = STATUS_BADGE_MAP[booking.status] ?? {
                label: booking.status.replaceAll("_", " "),
                variant: "default" as const,
                dotClass: "bg-muted",
              };
              const vehicleName = vehicle
                ? vehicle.title || `${vehicle.make} ${vehicle.model}`
                : "Vehicle";
              const shopLabel = shop ? `${shop.name} · ${shop.city}` : "Rental shop";
              const fulfillmentLabel =
                booking.fulfillment_type === "delivery"
                  ? booking.delivery_address
                    ? `Delivery · ${booking.delivery_address}`
                    : "Delivery"
                  : "Shop pickup";

              return (
                <article
                  key={booking.id}
                  className="flex items-center justify-between gap-6 rounded-lg border border-border bg-surface p-5 transition-colors hover:border-primary/40"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-5">
                    <div className="h-28 w-40 shrink-0 overflow-hidden rounded-[4px] border border-border bg-surface-muted">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={vehicleName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <VehicleThumbnailPlaceholder />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs font-semibold tracking-wide text-muted tabular-slashed">
                          {booking.booking_reference}
                        </span>
                        <Badge variant={statusMeta.variant}>
                          <span
                            aria-hidden="true"
                            className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dotClass)}
                          />
                          {statusMeta.label}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-2">
                        <h2 className="truncate text-base font-semibold text-foreground">
                          {vehicleName}
                        </h2>
                        {vehicle?.unit_identifier && (
                          <span className="shrink-0 text-xs text-muted">
                            ({vehicle.unit_identifier})
                          </span>
                        )}
                      </div>

                      <p className="truncate text-sm text-muted">
                        {shopLabel} · {fulfillmentLabel}
                      </p>

                      <p className="text-xs text-muted tabular-nums">
                        {formatDateTime(booking.start_time)} – {formatDateTime(booking.end_time)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-3">
                    <p className="text-lg font-bold text-foreground tabular-nums">
                      {formatCurrency(booking.total_amount, booking.currency)}
                    </p>
                    <Link
                      href={`/dashboard/bookings/${booking.id}`}
                      className="inline-flex h-8 items-center justify-center rounded-[6px] bg-primary px-3 text-xs font-semibold text-primary-foreground transition-[background-color,border-color,color,filter] duration-[120ms] ease-out hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      View Details
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Mobile stacked cards */}
          <div className="space-y-3 md:hidden">
            {filteredBookings.map((booking) => {
              const vehicle = resolveVehicle(booking.vehicles);
              const shop = resolveShop(booking.rental_shops);
              const imageUrl = getPrimaryImageUrl(vehicle);
              const statusMeta = STATUS_BADGE_MAP[booking.status] ?? {
                label: booking.status.replaceAll("_", " "),
                variant: "default" as const,
                dotClass: "bg-muted",
              };
              const vehicleName = vehicle
                ? vehicle.title || `${vehicle.make} ${vehicle.model}`
                : "Vehicle";
              const shopLabel = shop ? `${shop.name} · ${shop.city}` : "Rental shop";

              return (
                <article
                  key={booking.id}
                  className="space-y-3 rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted tabular-slashed">
                      {booking.booking_reference}
                    </span>
                    <Badge variant={statusMeta.variant}>
                      <span
                        aria-hidden="true"
                        className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dotClass)}
                      />
                      {statusMeta.label}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-[4px] border border-border bg-surface-muted">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={vehicleName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <VehicleThumbnailPlaceholder />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <h2 className="truncate text-sm font-semibold text-foreground">
                        {vehicleName}
                      </h2>
                      <p className="truncate text-xs text-muted">{shopLabel}</p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {formatDateTime(booking.start_time)} – {formatDateTime(booking.end_time)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3">
                    <p className="text-base font-bold text-foreground tabular-nums">
                      {formatCurrency(booking.total_amount, booking.currency)}
                    </p>
                    <Link
                      href={`/dashboard/bookings/${booking.id}`}
                      className="inline-flex h-8 items-center justify-center rounded-[6px] bg-primary px-3 text-xs font-semibold text-primary-foreground transition-[background-color,border-color,color,filter] duration-[120ms] ease-out hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      View details
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
