import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import {
  resolveProviderTransition,
  type ProviderTransitionAction,
} from "@/lib/booking/state-machine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureBookingHandoverOtp } from "@/lib/booking/handover-otp";
import type { BookingRow } from "@/types/database";

const VALID_ACTIONS = new Set<ProviderTransitionAction>([
  "confirm",
  "reject",
  "start",
  "complete",
  "no_show",
  "cancel",
]);

/**
 * POST /api/provider/bookings/[bookingId]/transition
 * Executes an authorized provider lifecycle transition on an owned booking.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { bookingId } = await params;

  let body: { action?: unknown; note?: unknown };
  try {
    body = (await request.json()) as { action?: unknown; note?: unknown };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const action = body.action as ProviderTransitionAction;
  if (!VALID_ACTIONS.has(action)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid booking transition action." } },
      { status: 400 }
    );
  }

  const note =
    typeof body.note === "string" && body.note.trim().length > 0 ? body.note.trim() : null;

  if ((action === "reject" || action === "cancel") && !note) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A reason/note is required to reject or cancel." } },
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
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!booking) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Booking not found." } }, { status: 404 });
  }

  const resolution = resolveProviderTransition(booking.status, action);
  if (!resolution.ok) {
    return NextResponse.json(
      { error: { code: "INVALID_TRANSITION", message: resolution.message } },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const updateFields: Record<string, unknown> = { status: resolution.nextStatus };

  if (action === "confirm") updateFields.confirmed_at = nowIso;
  if (action === "start") updateFields.started_at = nowIso;
  if (action === "complete") updateFields.completed_at = nowIso;
  if (action === "reject" || action === "cancel") {
    updateFields.cancelled_at = nowIso;
    updateFields.cancelled_by = auth.ctx.userId;
    updateFields.cancellation_reason = note;
  }

  const { data: updated, error: updateError } = await adminClient
    .from("bookings")
    .update(updateFields)
    .eq("id", booking.id)
    .eq("status", booking.status)
    .select("*")
    .maybeSingle<BookingRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "TRANSITION_CONFLICT", message: updateError?.message ?? "Booking status changed concurrently." } },
      { status: 409 }
    );
  }

  if (action === "confirm") {
    const otpResult = await ensureBookingHandoverOtp(adminClient, booking.id);
    if (!otpResult.ok) {
      return NextResponse.json(
        { error: otpResult.error ?? "Failed to generate handover OTP." },
        { status: 500 }
      );
    }
  }

  await adminClient.from("booking_status_history").insert({
    booking_id: booking.id,
    from_status: booking.status,
    to_status: resolution.nextStatus,
    changed_by: auth.ctx.userId,
    note: note ?? `Provider action: ${action}`,
  });

  // Settle pay_at_pickup payment record when rental completes
  if (action === "complete") {
    await adminClient
      .from("payments")
      .update({ status: "paid", paid_at: nowIso })
      .eq("booking_id", booking.id)
      .eq("payment_method", "pay_at_pickup")
      .eq("status", "unpaid");
  }

  return NextResponse.json({ booking: updated });
}
