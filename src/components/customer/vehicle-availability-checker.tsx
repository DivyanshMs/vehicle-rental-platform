"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDateTime } from "@/lib/format";

export function VehicleAvailabilityChecker({
  vehicleId,
  deliveryEnabled,
  currentlyBookedUntil,
  dailyRate,
  currency = "INR",
}: {
  vehicleId: string;
  deliveryEnabled: boolean;
  currentlyBookedUntil?: string | null;
  dailyRate?: number;
  currency?: string;
}) {
  const router = useRouter();
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [isLoading, setIsLoading] = useState(false);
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

  function handleProceedToCheckout() {
    const params = new URLSearchParams({
      start: new Date(startTime).toISOString(),
      end: new Date(endTime).toISOString(),
      fulfillment: fulfillmentType,
    });
    if (fulfillmentType === "delivery" && deliveryAddress.trim()) {
      params.set("address", deliveryAddress.trim());
    }
    router.push(`/vehicles/${vehicleId}/checkout?${params.toString()}`);
  }

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="border-b border-border p-5">
        {dailyRate !== undefined ? (
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-2xl font-semibold tabular-nums text-foreground">
                {formatCurrency(dailyRate, currency)}
              </span>
              <span className="text-xs text-muted"> / day</span>
            </div>
            <span className="text-xs font-medium text-muted">Live availability</span>
          </div>
        ) : (
          <h2 className="text-lg font-semibold text-foreground">Book This Vehicle</h2>
        )}
        <p className="mt-1 text-xs text-muted">
          Select your pickup and return window to check live availability and reserve.
        </p>
      </div>

      <div className="space-y-4 p-5">
        {currentlyBookedUntil && (
          <p
            role="status"
            className="rounded-[6px] border border-warning/30 bg-warning-container p-3 text-xs font-medium text-on-warning-container"
          >
            Currently booked until {formatDateTime(currentlyBookedUntil)}. You can reserve
            non-overlapping dates after that time.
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
            <label htmlFor="fulfillment" className="text-[13px] font-medium text-foreground">
              Fulfillment Method
            </label>
            <select
              id="fulfillment"
              value={fulfillmentType}
              onChange={(e) => {
                setFulfillmentType(e.target.value as "pickup" | "delivery");
                setResult(null);
              }}
              className="h-10 rounded-[6px] border border-border bg-surface px-3 py-0 text-sm leading-10 text-foreground transition-colors duration-[120ms] hover:border-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
          <p
            role="alert"
            className="rounded-[6px] border border-danger/30 bg-danger-container p-3 text-xs text-on-danger-container"
          >
            {error}
          </p>
        )}

        {result && (
          <div
            className={`space-y-3 rounded-[6px] border p-4 text-sm ${
              result.available
                ? "border-border bg-background text-foreground"
                : "border-warning/30 bg-warning-container text-on-warning-container"
            }`}
          >
            {result.available && result.pricing ? (
              <>
                <div className="flex items-center gap-2 text-xs font-semibold text-success">
                  <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                  Available for your selected dates
                </div>
                <div className="space-y-1.5 border-t border-border pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Base Charge</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {formatCurrency(result.pricing.base_amount, result.pricing.currency)}
                    </span>
                  </div>
                  {result.pricing.delivery_fee > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Delivery Fee</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatCurrency(result.pricing.delivery_fee, result.pricing.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                    <span>Estimated Total</span>
                    <span className="tabular-nums">
                      {formatCurrency(result.pricing.total_amount, result.pricing.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Refundable Security Deposit (at handover)</span>
                    <span className="tabular-nums">
                      {formatCurrency(result.pricing.security_deposit, result.pricing.currency)}
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="accent"
                  size="lg"
                  className="w-full"
                  disabled={fulfillmentType === "delivery" && deliveryAddress.trim().length < 5}
                  onClick={handleProceedToCheckout}
                >
                  Continue to Checkout
                </Button>
              </>
            ) : (
              <p className="text-xs font-semibold">Unavailable ({result.reason ?? "CONFLICT"})</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
