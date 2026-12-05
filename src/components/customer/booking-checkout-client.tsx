"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  loadRazorpayScript,
  type RazorpaySuccessResponse,
} from "@/components/customer/razorpay-pay-button";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface CheckoutVehicleInfo {
  id: string;
  title: string;
  category: string;
  daily_rate: number;
  currency: string;
  primary_image_url: string | null;
}

export interface CheckoutShopInfo {
  id: string;
  name: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  phone: string;
  delivery_enabled: boolean;
  delivery_fee: number;
  delivery_radius_km: number | null;
}

export interface CheckoutPricing {
  base_amount: number;
  delivery_fee: number;
  total_amount: number;
  security_deposit: number;
  currency: string;
}

export interface BookingCheckoutClientProps {
  vehicle: CheckoutVehicleInfo;
  shop: CheckoutShopInfo;
  startTimeIso: string;
  endTimeIso: string;
  initialFulfillment: "pickup" | "delivery";
  initialDeliveryAddress: string;
}

/**
 * Interactive Booking Checkout review and confirmation form connected to live availability & POST /api/bookings.
 */
export function BookingCheckoutClient({
  vehicle,
  shop,
  startTimeIso,
  endTimeIso,
  initialFulfillment,
  initialDeliveryAddress,
}: BookingCheckoutClientProps) {
  const router = useRouter();
  const [fulfillmentType, setFulfillmentType] = useState<"pickup" | "delivery">(
    initialFulfillment === "delivery" && shop.delivery_enabled ? "delivery" : "pickup"
  );
  const [deliveryAddress, setDeliveryAddress] = useState(initialDeliveryAddress);
  const [deliveryLat, setDeliveryLat] = useState("");
  const [deliveryLng, setDeliveryLng] = useState("");
  const [geoError, setGeoError] = useState<string | null>(null);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"online" | "pay_at_pickup">("pay_at_pickup");
  const [createdPendingBookingId, setCreatedPendingBookingId] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [termsError, setTermsError] = useState<string | null>(null);

  const [isCheckingAvailability, setIsCheckingAvailability] = useState(true);
  const [isAvailable, setIsAvailable] = useState(false);
  const [availabilityReason, setAvailabilityReason] = useState<string | null>(null);
  const [pricing, setPricing] = useState<CheckoutPricing | null>(null);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function checkAvailability() {
      setIsCheckingAvailability(true);
      setSubmitError(null);
      try {
        const params = new URLSearchParams({
          start_time: startTimeIso,
          end_time: endTimeIso,
          fulfillment_type: fulfillmentType,
        });
        const latNum = deliveryLat.trim() ? Number(deliveryLat) : null;
        const lngNum = deliveryLng.trim() ? Number(deliveryLng) : null;
        if (
          fulfillmentType === "delivery" &&
          latNum !== null &&
          lngNum !== null &&
          Number.isFinite(latNum) &&
          Number.isFinite(lngNum)
        ) {
          params.set("delivery_lat", String(latNum));
          params.set("delivery_lng", String(lngNum));
        }

        const res = await fetch(
          `/api/vehicles/${vehicle.id}/availability?${params.toString()}`
        );
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok) {
          setIsAvailable(false);
          setPricing(null);
          setDeliveryDistanceKm(null);
          setAvailabilityReason(
            data.error?.message ?? "Unable to verify availability for this time window."
          );
          return;
        }

        setIsAvailable(Boolean(data.available));
        setPricing(data.pricing ?? null);
        setDeliveryDistanceKm(typeof data.distance_km === "number" ? data.distance_km : null);
        if (!data.available) {
          if (data.reason === "OUT_OF_DELIVERY_RADIUS") {
            setAvailabilityReason(
              `Selected delivery location is ${data.distance_km} km from the shop, exceeding the ${data.delivery_radius_km} km delivery radius.`
            );
          } else if (data.reason === "DELIVERY_NOT_SUPPORTED") {
            setAvailabilityReason("This rental shop does not offer customer delivery.");
          } else {
            setAvailabilityReason(
              `This vehicle is unavailable for the selected window (${data.reason ?? "CONFLICT"}).`
            );
          }
        } else {
          setAvailabilityReason(null);
        }
      } catch {
        if (!cancelled) {
          setIsAvailable(false);
          setPricing(null);
          setDeliveryDistanceKm(null);
          setAvailabilityReason("Network error while verifying vehicle availability.");
        }
      } finally {
        if (!cancelled) {
          setIsCheckingAvailability(false);
        }
      }
    }

    void checkAvailability();
    return () => {
      cancelled = true;
    };
  }, [vehicle.id, startTimeIso, endTimeIso, fulfillmentType, deliveryLat, deliveryLng]);

  function handleUseCurrentLocation() {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeliveryLat(pos.coords.latitude.toFixed(6));
        setDeliveryLng(pos.coords.longitude.toFixed(6));
      },
      () => {
        setGeoError("Unable to access your current location. You can enter coordinates manually.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleConfirmBooking() {
    setSubmitError(null);
    setAddressError(null);
    setTermsError(null);

    if (fulfillmentType === "delivery" && deliveryAddress.trim().length < 5) {
      setAddressError("Please enter a valid delivery street address (at least 5 characters).");
      return;
    }

    if (!termsAccepted) {
      setTermsError("Please acknowledge the rental terms and conditions before confirming.");
      return;
    }

    if (!isAvailable || isCheckingAvailability) {
      setSubmitError(
        availabilityReason ?? "Please wait for live availability verification to finish."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let bookingId = createdPendingBookingId;

      if (!bookingId) {
        const res = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vehicle_id: vehicle.id,
            start_time: startTimeIso,
            end_time: endTimeIso,
            fulfillment_type: fulfillmentType,
            delivery_address: fulfillmentType === "delivery" ? deliveryAddress.trim() : null,
            delivery_lat:
              fulfillmentType === "delivery" && deliveryLat.trim()
                ? Number(deliveryLat)
                : null,
            delivery_lng:
              fulfillmentType === "delivery" && deliveryLng.trim()
                ? Number(deliveryLng)
                : null,
            payment_method: paymentMethod,
          }),
        });

        if (res.status === 401) {
          const nextUrl = `/vehicles/${vehicle.id}/checkout?start=${encodeURIComponent(
            startTimeIso
          )}&end=${encodeURIComponent(endTimeIso)}&fulfillment=${fulfillmentType}`;
          router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
          return;
        }

        const data = (await res.json()) as {
          booking?: { id: string };
          error?: { message?: string };
        };

        if (!res.ok || !data.booking) {
          setSubmitError(data.error?.message ?? "Booking could not be submitted.");
          return;
        }

        bookingId = data.booking.id;
        setCreatedPendingBookingId(bookingId);
      }

      if (paymentMethod === "pay_at_pickup") {
        router.push(`/dashboard/bookings/${bookingId}`);
        router.refresh();
        return;
      }

      // Online payment flow via Razorpay
      const orderRes = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: bookingId }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setSubmitError(
          orderData.error?.message ??
            "Reservation hold created, but Razorpay order initiation failed. You can retry from your booking details."
        );
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setSubmitError(
          "Reservation hold created, but Razorpay Checkout could not load. Please retry or pay from your booking details."
        );
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "RENT&GO",
        description: `Booking ${orderData.booking_reference}`,
        order_id: orderData.order_id,
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verifyRes = await fetch("/api/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                booking_id: bookingId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
              setSubmitError(
                verifyData.error?.message ?? "Payment signature verification failed."
              );
              setIsSubmitting(false);
              return;
            }
            router.push(`/dashboard/bookings/${bookingId}`);
            router.refresh();
          } catch {
            setSubmitError("Network error while verifying payment.");
            setIsSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitError(
              "Payment window closed. Your temporary reservation hold is active — click Confirm Booking to retry or view your booking."
            );
            setIsSubmitting(false);
          },
        },
      });

      rzp.on("payment.failed", (resp) => {
        setSubmitError(
          resp.error?.description ??
            "Payment failed. Your temporary reservation hold is still active; you can retry now."
        );
        setIsSubmitting(false);
      });

      rzp.open();
      return;
    } catch {
      setSubmitError("Network error while submitting your booking. Please try again.");
    } finally {
      if (paymentMethod === "pay_at_pickup") {
        setIsSubmitting(false);
      }
    }
  }

  const displayCurrency = pricing?.currency ?? vehicle.currency;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={`/vehicles/${vehicle.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground"
          >
            &larr; Back to {vehicle.title}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground md:text-[32px] md:leading-[1.15]">
            Review and confirm booking
          </h1>
        </div>
      </div>

      {(submitError || (!isCheckingAvailability && !isAvailable && availabilityReason)) && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-lg border border-danger/40 bg-danger-container p-4 text-on-danger-container"
        >
          <div>
            <h2 className="text-sm font-semibold">Booking could not be submitted</h2>
            <p className="mt-0.5 text-xs">{submitError ?? availabilityReason}</p>
            {createdPendingBookingId && (
              <Link
                href={`/dashboard/bookings/${createdPendingBookingId}`}
                className="mt-2 inline-block text-xs font-semibold underline"
              >
                View pending booking &rarr;
              </Link>
            )}
          </div>
          {submitError && (
            <button
              type="button"
              onClick={() => setSubmitError(null)}
              className="shrink-0 text-xs font-semibold underline"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Column: Fulfillment, Payment, Terms */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Fulfillment Method */}
          <section className="space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-foreground sm:text-xl">
              1. Fulfillment method
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-[6px] p-4 transition-colors",
                  fulfillmentType === "pickup"
                    ? "border-2 border-primary bg-surface"
                    : "border border-border bg-surface hover:border-primary"
                )}
              >
                <input
                  type="radio"
                  name="fulfillment"
                  value="pickup"
                  checked={fulfillmentType === "pickup"}
                  onChange={() => {
                    setFulfillmentType("pickup");
                    setAddressError(null);
                  }}
                  className="mt-0.5 text-primary focus:ring-primary"
                />
                <div>
                  <span className="block text-sm font-semibold text-foreground">
                    Pickup from shop
                  </span>
                  <span className="text-xs text-muted">Free · Collect at shop counter</span>
                </div>
              </label>

              <label
                className={cn(
                  "flex items-start gap-3 rounded-[6px] p-4 transition-colors",
                  !shop.delivery_enabled
                    ? "cursor-not-allowed border border-border bg-surface-muted opacity-60"
                    : fulfillmentType === "delivery"
                    ? "cursor-pointer border-2 border-primary bg-surface"
                    : "cursor-pointer border border-border bg-surface hover:border-primary"
                )}
              >
                <input
                  type="radio"
                  name="fulfillment"
                  value="delivery"
                  disabled={!shop.delivery_enabled}
                  checked={fulfillmentType === "delivery"}
                  onChange={() => setFulfillmentType("delivery")}
                  className="mt-0.5 text-primary focus:ring-primary"
                />
                <div>
                  <span className="block text-sm font-semibold text-foreground">
                    Delivery to you
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    {shop.delivery_enabled
                      ? `+${formatCurrency(shop.delivery_fee, vehicle.currency)}${
                          shop.delivery_radius_km ? ` · Within ${shop.delivery_radius_km} km` : ""
                        }`
                      : "Not offered by this shop"}
                  </span>
                </div>
              </label>
            </div>

            {fulfillmentType === "pickup" ? (
              <div className="rounded-[6px] border border-border bg-background p-4 text-sm">
                <p className="font-semibold text-foreground">{shop.name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {shop.address_line}, {shop.city}, {shop.state} {shop.postal_code}
                </p>
                <p className="mt-1 text-xs text-muted tabular-nums">Shop contact: {shop.phone}</p>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <Input
                  id="checkout-delivery-address"
                  label="Delivery street address"
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    if (addressError) setAddressError(null);
                  }}
                  placeholder="House/Flat #, Street, Landmark, City"
                  error={addressError ?? undefined}
                  required
                />

                <div className="space-y-2 rounded-[6px] border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      Delivery location coordinates (for radius check)
                    </span>
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      className="text-xs font-semibold text-primary underline hover:opacity-80"
                    >
                      Use current location
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      id="checkout-delivery-lat"
                      label="Latitude (optional)"
                      type="number"
                      step="any"
                      value={deliveryLat}
                      onChange={(e) => setDeliveryLat(e.target.value)}
                      placeholder="e.g. 30.3165"
                      className="tabular-nums"
                    />
                    <Input
                      id="checkout-delivery-lng"
                      label="Longitude (optional)"
                      type="number"
                      step="any"
                      value={deliveryLng}
                      onChange={(e) => setDeliveryLng(e.target.value)}
                      placeholder="e.g. 78.0322"
                      className="tabular-nums"
                    />
                  </div>
                  {geoError && (
                    <p role="alert" className="text-xs text-danger">
                      {geoError}
                    </p>
                  )}
                  {deliveryDistanceKm !== null && (
                    <p
                      className={cn(
                        "text-xs font-medium tabular-nums",
                        isAvailable ? "text-success" : "text-danger"
                      )}
                    >
                      {isAvailable
                        ? `Eligible for delivery · ${deliveryDistanceKm} km from shop${
                            shop.delivery_radius_km ? ` (within ${shop.delivery_radius_km} km)` : ""
                          }`
                        : `Out of delivery range · ${deliveryDistanceKm} km from shop (max ${shop.delivery_radius_km} km)`}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Standard local delivery fee</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatCurrency(shop.delivery_fee, vehicle.currency)}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* 2. Payment Method */}
          <section className="space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-foreground sm:text-xl">
              2. Payment method
            </h2>

            <div className="space-y-2.5">
              <label
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-[6px] bg-surface p-4 transition-colors",
                  paymentMethod === "online"
                    ? "border-2 border-primary"
                    : "border border-border hover:border-primary"
                )}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="payment"
                    value="online"
                    checked={paymentMethod === "online"}
                    onChange={() => setPaymentMethod("online")}
                    className="text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-foreground">
                      Pay online now (Razorpay)
                    </span>
                    <span className="text-xs text-muted">
                      Card, UPI, or NetBanking · 30-minute hold while completing payment
                    </span>
                  </div>
                </div>
              </label>

              <label
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-[6px] bg-surface p-4 transition-colors",
                  paymentMethod === "pay_at_pickup"
                    ? "border-2 border-primary"
                    : "border border-border hover:border-primary"
                )}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="payment"
                    value="pay_at_pickup"
                    checked={paymentMethod === "pay_at_pickup"}
                    onChange={() => setPaymentMethod("pay_at_pickup")}
                    className="text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-foreground">
                      Pay at shop pickup
                    </span>
                    <span className="text-xs text-muted">
                      Settle the rental balance and refundable deposit directly at handover
                    </span>
                  </div>
                </div>
              </label>
            </div>
          </section>

          {/* 3. Terms & Conditions */}
          <section className="space-y-2 rounded-lg border border-border bg-surface p-4 sm:p-6">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                id="checkout-terms"
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  if (termsError) setTermsError(null);
                }}
                className="mt-0.5 rounded-[4px] border-border text-primary focus:ring-primary"
              />
              <span className="text-sm text-muted">
                I confirm that I hold a valid driver&apos;s license for this vehicle category and
                agree to the rental terms and cancellation policy.
              </span>
            </label>
            {termsError && (
              <p role="alert" className="pl-7 text-xs font-medium text-danger">
                {termsError}
              </p>
            )}
          </section>
        </div>

        {/* Right Column: Sticky Booking & Pricing Summary */}
        <aside className="space-y-5 rounded-lg border border-border bg-surface p-5 lg:sticky lg:top-6 lg:col-span-5 lg:p-6">
          <div className="flex items-center gap-4 border-b border-border pb-4">
            <div className="aspect-video w-28 shrink-0 overflow-hidden rounded-[4px] border border-border bg-surface-muted">
              {vehicle.primary_image_url ? (
                <img
                  src={vehicle.primary_image_url}
                  alt={vehicle.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-muted">
                  No photo
                </div>
              )}
            </div>
            <div className="min-w-0">
              <span className="text-xs font-medium capitalize text-muted">
                {vehicle.category}
              </span>
              <h2 className="truncate text-base font-semibold text-foreground">{vehicle.title}</h2>
              <p className="truncate text-xs text-muted">{shop.name}</p>
            </div>
          </div>

          <dl className="space-y-2 border-b border-border pb-4 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Start</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatDateTime(startTimeIso)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">End</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatDateTime(endTimeIso)}
              </dd>
            </div>
          </dl>

          {isCheckingAvailability ? (
            <div className="space-y-2 py-2 text-xs text-muted">
              <p>Verifying live availability and calculating pricing...</p>
            </div>
          ) : pricing ? (
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Base rental</span>
                <span className="text-foreground tabular-nums">
                  {formatCurrency(pricing.base_amount, displayCurrency)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">
                  {fulfillmentType === "delivery" ? "Delivery fee" : "Shop pickup"}
                </span>
                <span className="text-foreground tabular-nums">
                  {formatCurrency(pricing.delivery_fee, displayCurrency)}
                </span>
              </div>
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <span className="text-base font-semibold text-foreground">Total payable</span>
                <span className="text-2xl font-bold text-foreground tabular-nums">
                  {formatCurrency(pricing.total_amount, displayCurrency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Refundable security deposit (at handover)</span>
                <span className="tabular-nums">
                  {formatCurrency(pricing.security_deposit, displayCurrency)}
                </span>
              </div>
            </div>
          ) : null}

          <Button
            type="button"
            variant="accent"
            size="lg"
            className="w-full"
            isLoading={isSubmitting || isCheckingAvailability}
            disabled={!isAvailable || isCheckingAvailability}
            onClick={handleConfirmBooking}
          >
            Confirm Booking
          </Button>

          <p className="text-center text-xs text-muted">
            You can cancel pending bookings before shop confirmation.
          </p>
        </aside>
      </div>
    </div>
  );
}
