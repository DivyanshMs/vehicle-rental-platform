import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingHandoverOtpRow, BookingRow } from "@/types/database";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

/**
 * POST /api/provider/bookings/[bookingId]/verify-handover
 * Verifies the customer's 6-digit handover OTP and transitions the booking to active.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { bookingId } = await params;

  let body: { otp?: unknown };
  try {
    body = (await request.json()) as { otp?: unknown };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const submittedOtp = typeof body.otp === "string" ? body.otp.trim() : "";
  if (!/^\d{6}$/.test(submittedOtp)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Please enter a valid 6-digit handover OTP." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: booking, error: fetchError } = await adminClient
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<BookingRow>();

  if (fetchError) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: fetchError.message } },
      { status: 400 }
    );
  }
  if (!booking) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Booking not found." } },
      { status: 404 }
    );
  }

  const expectedStatus = booking.fulfillment_type === "delivery" ? "out_for_delivery" : "confirmed";
  if (booking.status !== expectedStatus) {
    const message =
      booking.fulfillment_type === "delivery"
        ? "Delivery bookings must be marked out for delivery before handover OTP verification."
        : "Pickup bookings must be confirmed before handover OTP verification.";
    return NextResponse.json(
      { error: { code: "INVALID_TRANSITION", message } },
      { status: 409 }
    );
  }

  const { data: otpRow, error: otpFetchError } = await adminClient
    .from("booking_handover_otps")
    .select("*")
    .eq("booking_id", booking.id)
    .maybeSingle<BookingHandoverOtpRow>();

  if (otpFetchError) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: otpFetchError.message } },
      { status: 400 }
    );
  }
  if (!otpRow) {
    return NextResponse.json(
      {
        error: {
          code: "OTP_NOT_FOUND",
          message: "Handover OTP has not been generated for this booking.",
        },
      },
      { status: 404 }
    );
  }
  if (otpRow.verified_at) {
    return NextResponse.json(
      {
        error: {
          code: "OTP_ALREADY_VERIFIED",
          message: "Handover OTP has already been verified.",
        },
      },
      { status: 409 }
    );
  }

  const nowMs = Date.now();
  const lockedUntilMs = otpRow.locked_until ? new Date(otpRow.locked_until).getTime() : 0;
  if (lockedUntilMs > nowMs) {
    return NextResponse.json(
      {
        error: {
          code: "OTP_LOCKED",
          message: "Too many incorrect OTP attempts. Please wait before trying again.",
          locked_until: otpRow.locked_until,
        },
      },
      { status: 429 }
    );
  }

  const expectedBuf = Buffer.from(otpRow.otp_code, "utf8");
  const submittedBuf = Buffer.from(submittedOtp, "utf8");
  const isMatch =
    expectedBuf.length === submittedBuf.length && timingSafeEqual(expectedBuf, submittedBuf);

  if (!isMatch) {
    const baseAttempts = lockedUntilMs > 0 && lockedUntilMs <= nowMs ? 0 : otpRow.failed_attempts;
    const nextAttempts = baseAttempts + 1;
    const isNowLocked = nextAttempts >= MAX_FAILED_ATTEMPTS;
    const lockedUntilIso = isNowLocked
      ? new Date(nowMs + LOCKOUT_MINUTES * 60 * 1000).toISOString()
      : null;

    await adminClient
      .from("booking_handover_otps")
      .update({
        failed_attempts: nextAttempts,
        locked_until: lockedUntilIso,
      })
      .eq("booking_id", booking.id);

    if (isNowLocked) {
      return NextResponse.json(
        {
          error: {
            code: "OTP_LOCKED",
            message: `Too many incorrect OTP attempts. Locked for ${LOCKOUT_MINUTES} minutes.`,
            locked_until: lockedUntilIso,
          },
        },
        { status: 429 }
      );
    }

    const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
    return NextResponse.json(
      {
        error: {
          code: "INVALID_OTP",
          message: `Incorrect handover OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        },
      },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: verifiedOtpRow, error: verifyUpdateError } = await adminClient
    .from("booking_handover_otps")
    .update({
      verified_at: nowIso,
      verified_by: auth.ctx.userId,
      locked_until: null,
    })
    .eq("booking_id", booking.id)
    .is("verified_at", null)
    .select("booking_id")
    .maybeSingle<{ booking_id: string }>();

  if (verifyUpdateError || !verifiedOtpRow) {
    return NextResponse.json(
      {
        error: {
          code: "OTP_VERIFICATION_CONFLICT",
          message: verifyUpdateError?.message ?? "Handover OTP was already verified.",
        },
      },
      { status: 409 }
    );
  }

  const { data: updatedBooking, error: bookingUpdateError } = await adminClient
    .from("bookings")
    .update({
      status: "active",
      started_at: nowIso,
    })
    .eq("id", booking.id)
    .eq("status", expectedStatus)
    .select("*")
    .maybeSingle<BookingRow>();

  if (bookingUpdateError || !updatedBooking) {
    return NextResponse.json(
      {
        error: {
          code: "DB_ERROR",
          message: bookingUpdateError?.message ?? "Failed to update booking to active.",
        },
      },
      { status: 400 }
    );
  }

  await adminClient.from("booking_status_history").insert({
    booking_id: booking.id,
    from_status: booking.status,
    to_status: "active",
    changed_by: auth.ctx.userId,
    note: "Handover OTP verified; rental started",
  });

  return NextResponse.json({ booking: updatedBooking });
}
