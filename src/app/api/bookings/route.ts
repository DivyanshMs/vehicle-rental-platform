import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { releaseExpiredBookingHolds } from "@/lib/payments/payment-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateCreateBookingPayload } from "@/lib/validation/booking";
import type { BookingRow } from "@/types/database";

/**
 * GET /api/bookings
 * Lists bookings belonging to the authenticated customer.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("bookings")
    .select("*, vehicles(id, title, unit_identifier, category), rental_shops(id, name, city), payments(status, payment_method, amount)")
    .eq("customer_id", auth.ctx.userId)
    .order("created_at", { ascending: false });

  if (status) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ bookings: data ?? [] });
}

/**
 * POST /api/bookings
 * Atomically reserves a physical vehicle via `create_booking_atomic` RPC.
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const validated = validateCreateBookingPayload(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: validated.message } },
      { status: 400 }
    );
  }

  const input = validated.data;
  const supabase = await createSupabaseServerClient();

  try {
    await releaseExpiredBookingHolds(createSupabaseAdminClient(), input.vehicle_id);
  } catch {
    // Non-fatal: GIST constraint and RPC still enforce booking rules
  }

  const { data, error } = await supabase.rpc("create_booking_atomic", {
    p_customer_id: auth.ctx.userId,
    p_vehicle_id: input.vehicle_id,
    p_start_time: input.start_time,
    p_end_time: input.end_time,
    p_fulfillment_type: input.fulfillment_type,
    p_delivery_address: input.delivery_address,
    p_delivery_lat: input.delivery_lat,
    p_delivery_lng: input.delivery_lng,
    p_payment_method: input.payment_method,
  });

  if (error) {
    if (error.code === "23P01") {
      return NextResponse.json(
        {
          error: {
            code: "BOOKING_CONFLICT",
            message: "The selected vehicle is already reserved or blocked for this time window.",
          },
        },
        { status: 409 }
      );
    }
    if (error.code === "42501") {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: error.message } },
        { status: 403 }
      );
    }
    if (error.code === "P0002") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: error.message } },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: { code: "BOOKING_ERROR", message: error.message } },
      { status: 400 }
    );
  }

  return NextResponse.json({ booking: data as BookingRow }, { status: 201 });
}
