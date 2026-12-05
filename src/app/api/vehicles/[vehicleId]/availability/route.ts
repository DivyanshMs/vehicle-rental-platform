import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(2));
}

/**
 * GET /api/vehicles/[vehicleId]/availability?start_time=...&end_time=...&fulfillment_type=pickup|delivery&delivery_lat=...&delivery_lng=...
 * Checks real-time vehicle availability, server-side delivery eligibility/radius, and computes estimated pricing.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const { vehicleId } = await params;
  const { searchParams } = new URL(request.url);
  const startRaw = searchParams.get("start_time");
  const endRaw = searchParams.get("end_time");
  const fulfillment = searchParams.get("fulfillment_type") === "delivery" ? "delivery" : "pickup";
  const deliveryLatRaw = searchParams.get("delivery_lat");
  const deliveryLngRaw = searchParams.get("delivery_lng");

  if (!startRaw || !endRaw) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "start_time and end_time are required." } },
      { status: 400 }
    );
  }

  const startMs = Date.parse(startRaw);
  const endMs = Date.parse(endRaw);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "end_time must be after start_time." } },
      { status: 400 }
    );
  }
  if (startMs <= Date.now()) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "start_time must be in the future." } },
      { status: 400 }
    );
  }

  let deliveryLat: number | null = null;
  let deliveryLng: number | null = null;
  if (deliveryLatRaw !== null || deliveryLngRaw !== null) {
    const parsedLat = Number(deliveryLatRaw);
    const parsedLng = Number(deliveryLngRaw);
    if (
      deliveryLatRaw === null ||
      deliveryLngRaw === null ||
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Valid delivery_lat and delivery_lng are required." } },
        { status: 400 }
      );
    }
    deliveryLat = parsedLat;
    deliveryLng = parsedLng;
  }

  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();
  const supabase = createSupabaseAdminClient();

  const { data: vehicle } = await supabase
    .from("vehicles")
    .select(
      "id, hourly_rate, daily_rate, currency, specs, rental_shops!inner(latitude, longitude, delivery_enabled, delivery_radius_km, delivery_fee, verification_status, is_active, providers!inner(verification_status, is_suspended))"
    )
    .eq("id", vehicleId)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .eq("rental_shops.verification_status", "approved")
    .eq("rental_shops.is_active", true)
    .eq("rental_shops.providers.verification_status", "approved")
    .eq("rental_shops.providers.is_suspended", false)
    .maybeSingle();

  if (!vehicle) {
    return NextResponse.json({ available: false, reason: "VEHICLE_UNAVAILABLE" });
  }

  const shop = Array.isArray(vehicle.rental_shops) ? vehicle.rental_shops[0] : vehicle.rental_shops;

  let distanceKm: number | null = null;
  const deliveryRadiusKm =
    shop?.delivery_radius_km !== null && shop?.delivery_radius_km !== undefined
      ? Number(shop.delivery_radius_km)
      : null;

  if (fulfillment === "delivery") {
    if (!shop?.delivery_enabled) {
      return NextResponse.json({
        available: false,
        reason: "DELIVERY_NOT_SUPPORTED",
        delivery_eligible: false,
      });
    }

    if (deliveryLat !== null && deliveryLng !== null) {
      distanceKm = haversineDistanceKm(
        Number(shop.latitude),
        Number(shop.longitude),
        deliveryLat,
        deliveryLng
      );
      if (deliveryRadiusKm !== null && distanceKm > deliveryRadiusKm) {
        return NextResponse.json({
          available: false,
          reason: "OUT_OF_DELIVERY_RADIUS",
          delivery_eligible: false,
          distance_km: distanceKm,
          delivery_radius_km: deliveryRadiusKm,
        });
      }
    }
  }

  const [{ count: bookingConflicts }, { count: blockConflicts }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("vehicle_id", vehicleId)
      .in("status", ["pending", "confirmed", "out_for_delivery", "active"])
      .lt("start_time", endIso)
      .gt("end_time", startIso),
    supabase
      .from("vehicle_blocks")
      .select("id", { count: "exact", head: true })
      .eq("vehicle_id", vehicleId)
      .lt("start_time", endIso)
      .gt("end_time", startIso),
  ]);

  if ((bookingConflicts ?? 0) > 0) {
    return NextResponse.json({ available: false, reason: "OVERLAPPING_BOOKING" });
  }
  if ((blockConflicts ?? 0) > 0) {
    return NextResponse.json({ available: false, reason: "MAINTENANCE_BLOCK" });
  }

  const hours = (endMs - startMs) / 3_600_000;
  const baseAmount =
    hours < 24 && vehicle.hourly_rate !== null
      ? Number((Math.ceil(hours) * Number(vehicle.hourly_rate)).toFixed(2))
      : Number((Math.max(1, Math.ceil(hours / 24)) * Number(vehicle.daily_rate)).toFixed(2));

  const deliveryFee =
    fulfillment === "delivery" && shop?.delivery_enabled ? Number(shop.delivery_fee) : 0;

  return NextResponse.json({
    available: true,
    delivery_eligible: fulfillment === "delivery" ? Boolean(shop?.delivery_enabled) : true,
    distance_km: distanceKm,
    delivery_radius_km: deliveryRadiusKm,
    pricing: {
      base_amount: baseAmount,
      delivery_fee: deliveryFee,
      total_amount: Number((baseAmount + deliveryFee).toFixed(2)),
      security_deposit: Number((vehicle.specs as Record<string, unknown> | null)?.security_deposit ?? 0),
      currency: vehicle.currency,
    },
  });
}
