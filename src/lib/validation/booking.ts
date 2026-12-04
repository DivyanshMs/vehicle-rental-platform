import type { FulfillmentType } from "@/types/domain";

export interface ValidatedCreateBookingInput {
  vehicle_id: string;
  start_time: string;
  end_time: string;
  fulfillment_type: FulfillmentType;
  delivery_address: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  payment_method: "online" | "pay_at_pickup";
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates customer booking creation input on the server.
 * Normalizes timestamps to UTC ISO-8601 strings.
 */
export function validateCreateBookingPayload(
  body: Record<string, unknown>,
  nowMs = Date.now()
): { ok: true; data: ValidatedCreateBookingInput } | { ok: false; message: string } {
  const vehicleId = typeof body.vehicle_id === "string" ? body.vehicle_id.trim() : "";
  if (!UUID_REGEX.test(vehicleId)) {
    return { ok: false, message: "Valid vehicle_id is required." };
  }

  const startRaw = typeof body.start_time === "string" ? body.start_time : "";
  const endRaw = typeof body.end_time === "string" ? body.end_time : "";
  const startMs = Date.parse(startRaw);
  const endMs = Date.parse(endRaw);

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { ok: false, message: "Valid ISO-8601 start_time and end_time are required." };
  }
  if (startMs <= nowMs) {
    return { ok: false, message: "start_time must be in the future." };
  }
  if (endMs <= startMs) {
    return { ok: false, message: "end_time must be strictly after start_time." };
  }
  if (endMs - startMs < 3_600_000) {
    return { ok: false, message: "Minimum rental duration is 1 hour." };
  }

  const fulfillmentType = body.fulfillment_type;
  if (fulfillmentType !== "pickup" && fulfillmentType !== "delivery") {
    return { ok: false, message: "fulfillment_type must be 'pickup' or 'delivery'." };
  }

  let deliveryAddress: string | null = null;
  let deliveryLat: number | null = null;
  let deliveryLng: number | null = null;

  if (fulfillmentType === "delivery") {
    if (typeof body.delivery_address !== "string" || body.delivery_address.trim().length < 5) {
      return { ok: false, message: "A complete delivery_address is required for delivery." };
    }
    deliveryAddress = body.delivery_address.trim();

    if (body.delivery_lat !== undefined && body.delivery_lat !== null && body.delivery_lat !== "") {
      const lat = Number(body.delivery_lat);
      const lng = Number(body.delivery_lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return { ok: false, message: "Invalid delivery coordinates." };
      }
      deliveryLat = lat;
      deliveryLng = lng;
    }
  }

  let paymentMethod: "online" | "pay_at_pickup" = "pay_at_pickup";
  if (body.payment_method !== undefined) {
    if (body.payment_method !== "online" && body.payment_method !== "pay_at_pickup") {
      return { ok: false, message: "payment_method must be 'online' or 'pay_at_pickup'." };
    }
    paymentMethod = body.payment_method;
  }

  return {
    ok: true,
    data: {
      vehicle_id: vehicleId,
      start_time: new Date(startMs).toISOString(),
      end_time: new Date(endMs).toISOString(),
      fulfillment_type: fulfillmentType,
      delivery_address: deliveryAddress,
      delivery_lat: deliveryLat,
      delivery_lng: deliveryLng,
      payment_method: paymentMethod,
    },
  };
}
