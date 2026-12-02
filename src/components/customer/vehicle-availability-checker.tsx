"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";

export function VehicleAvailabilityChecker({
  vehicleId,
  deliveryEnabled,
  currentlyBookedUntil,
}: {
  vehicleId: string;
  deliveryEnabled: boolean;
  currentlyBookedUntil?: string | null;
}) {
  const router = useRouter();
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isBooking, setIsBooking] = useState(false);
  const [result, setResult] = useState<{
    available: boolean;
    reason?: string;
    pricing?: {
      base_amount: number;
      delivery_fee: number;
      total_amount: number;
      security_deposit: number;
      currency: string;
    };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCheck(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setIsLoading(true);

    try {
      const params = new URLSearchParams({
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
        fulfillment_type: fulfillmentType,
      });

      const res = await fetch(`/api/vehicles/${vehicleId}/availability?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message ?? "Failed to check availability.");
        return;
      }
      setResult(data);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleBook() {
    setError(null);
    setIsBooking(true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicle_id: vehicleId,
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
          fulfillment_type: fulfillmentType,
          delivery_address: fulfillmentType === "delivery" ? deliveryAddress : null,
        }),
      });

      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/vehicles/${vehicleId}`)}`);
        return;
      }

      const data = (await res.json()) as {
        booking?: { id: string };
        error?: { code?: string; message?: string };
      };

      if (!res.ok || !data.booking) {
        setError(data.error?.message ?? "Could not complete booking.");
        return;
      }

      router.push(`/dashboard/bookings/${data.booking.id}`);
      router.refresh();
    } finally {
      setIsBooking(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Book This Vehicle</CardTitle>
        <CardDescription>
          Select your pickup and return window to check live availability and reserve.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {currentlyBookedUntil && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs font-medium text-amber-800">
            Currently booked until{" "}
            {new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Kolkata",
            }).format(new Date(currentlyBookedUntil))}{" "}
            IST. You can only reserve non-overlapping dates after that time.
          </p>
        )}
        <form onSubmit={handleCheck} className="space-y-3">
          <Input
            label="Pickup Date & Time"
            type="datetime-local"
            required
            value={startTime}
            onChange={(e) => {
              setStartTime(e.target.value);
              setResult(null);
            }}
          />
          <Input
            label="Return Date & Time"
            type="datetime-local"
            required
            value={endTime}
            onChange={(e) => {
              setEndTime(e.target.value);
              setResult(null);
            }}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="fulfillment" className="text-sm font-medium text-foreground">
              Fulfillment Method
            </label>
            <select
              id="fulfillment"
              value={fulfillmentType}
              onChange={(e) => {
                setFulfillmentType(e.target.value as "pickup" | "delivery");
                setResult(null);
              }}
              className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
            >
              <option value="pickup">Shop Pickup</option>
              {deliveryEnabled && <option value="delivery">Customer Delivery</option>}
            </select>
          </div>

          {fulfillmentType === "delivery" && (
            <Input
              label="Delivery Address"
              required
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="House/Flat #, Street, Landmark, City"
            />
          )}

          <Button type="submit" variant="outline" className="w-full" isLoading={isLoading}>
            Check Availability &amp; Price
          </Button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-danger">
            {error}
          </p>
        )}

        {result && (
          <div
            className={`space-y-3 rounded-lg p-3 text-sm ${
              result.available
                ? "bg-emerald-50 text-emerald-900"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {result.available && result.pricing ? (
              <>
                <div className="space-y-1">
                  <p className="font-semibold">Available for your selected dates</p>
                  <p>Base Charge: {formatCurrency(result.pricing.base_amount, result.pricing.currency)}</p>
                  {result.pricing.delivery_fee > 0 && (
                    <p>
                      Delivery Fee:{" "}
                      {formatCurrency(result.pricing.delivery_fee, result.pricing.currency)}
                    </p>
                  )}
                  <p className="font-bold">
                    Estimated Total:{" "}
                    {formatCurrency(result.pricing.total_amount, result.pricing.currency)}
                  </p>
                  <p className="text-xs">
                    Refundable Security Deposit (at handover):{" "}
                    {formatCurrency(result.pricing.security_deposit, result.pricing.currency)}
                  </p>
                </div>
                <Button
                  type="button"
                  className="w-full"
                  isLoading={isBooking}
                  disabled={fulfillmentType === "delivery" && deliveryAddress.trim().length < 5}
                  onClick={handleBook}
                >
                  Confirm &amp; Create Booking
                </Button>
              </>
            ) : (
              <p className="font-medium">Unavailable ({result.reason ?? "CONFLICT"})</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
