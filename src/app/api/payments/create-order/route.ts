import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { releaseExpiredBookingHolds } from "@/lib/payments/payment-service";
import { createRazorpayOrder, getRazorpayConfig } from "@/lib/payments/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingRow, PaymentRow } from "@/types/database";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/payments/create-order
 * Creates a Razorpay Order server-side using the authoritative booking total_amount.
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

  const bookingId = typeof body.booking_id === "string" ? body.booking_id.trim() : "";
  if (!UUID_REGEX.test(bookingId)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Valid booking_id is required." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  await releaseExpiredBookingHolds(adminClient);

  const { data: booking, error: bookingError } = await adminClient
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .eq("customer_id", auth.ctx.userId)
    .maybeSingle<BookingRow>();

  if (bookingError) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: bookingError.message } },
      { status: 400 }
    );
  }

  if (!booking) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Booking not found." } },
      { status: 404 }
    );
  }

  if (booking.status !== "pending") {
    return NextResponse.json(
      {
        error: {
          code: "BOOKING_NOT_PENDING",
          message: `Cannot initiate payment for booking in status '${booking.status}'.`,
        },
      },
      { status: 409 }
    );
  }

  const { data: payment, error: paymentError } = await adminClient
    .from("payments")
    .select("*")
    .eq("booking_id", booking.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<PaymentRow>();

  if (paymentError || !payment) {
    return NextResponse.json(
      { error: { code: "PAYMENT_RECORD_NOT_FOUND", message: "Payment record not found for booking." } },
      { status: 404 }
    );
  }

  if (
    payment.status === "paid" ||
    payment.status === "refunded" ||
    payment.status === "partially_refunded"
  ) {
    return NextResponse.json(
      { error: { code: "ALREADY_PAID", message: "This booking has already been paid." } },
      { status: 409 }
    );
  }

  // Server-authoritative amount in smallest currency unit (paise)
  const amountPaise = Math.round(Number(booking.total_amount) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    return NextResponse.json(
      { error: { code: "INVALID_AMOUNT", message: "Booking total amount must be positive." } },
      { status: 400 }
    );
  }

  try {
    const { keyId } = getRazorpayConfig();
    const order = await createRazorpayOrder({
      amountPaise,
      currency: booking.currency || "INR",
      receipt: booking.booking_reference,
      notes: {
        booking_id: booking.id,
        booking_reference: booking.booking_reference,
        customer_id: auth.ctx.userId,
      },
    });

    const { error: updateError } = await adminClient
      .from("payments")
      .update({
        payment_method: "online",
        status: "initiated",
        gateway: "razorpay",
        gateway_order_id: order.id,
      })
      .eq("id", payment.id);

    if (updateError) {
      return NextResponse.json(
        { error: { code: "DB_ERROR", message: updateError.message } },
        { status: 500 }
      );
    }

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: keyId,
      booking_id: booking.id,
      booking_reference: booking.booking_reference,
      expires_at: booking.expires_at,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "RAZORPAY_ORDER_FAILED",
          message: err instanceof Error ? err.message : "Failed to create Razorpay order.",
        },
      },
      { status: 502 }
    );
  }
}
