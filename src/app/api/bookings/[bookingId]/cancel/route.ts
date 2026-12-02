import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { evaluateCustomerCancellation } from "@/lib/booking/state-machine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingRow } from "@/types/database";

/**
 * POST /api/bookings/[bookingId]/cancel
 * Allows the owning customer to cancel a pending or confirmed booking per policy.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  const { bookingId } = await params;

  let reason = "Cancelled by customer";
  try {
    const body = (await request.json()) as { reason?: unknown };
    if (typeof body.reason === "string" && body.reason.trim().length > 0) {
      reason = body.reason.trim();
    }
  } catch {
    // Optional body
  }

  const adminClient = createSupabaseAdminClient();
  const { data: booking, error: fetchError } = await adminClient
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .eq("customer_id", auth.ctx.userId)
    .maybeSingle<BookingRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!booking) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Booking not found." } }, { status: 404 });
  }

  const evaluation = evaluateCustomerCancellation(booking.status, booking.start_time);
  if (!evaluation.ok) {
    return NextResponse.json(
      { error: { code: "INVALID_TRANSITION", message: evaluation.message } },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await adminClient
    .from("bookings")
    .update({
      status: evaluation.nextStatus,
      cancellation_reason: reason,
      cancelled_by: auth.ctx.userId,
      cancelled_at: nowIso,
    })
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

  await adminClient.from("booking_status_history").insert({
    booking_id: booking.id,
    from_status: booking.status,
    to_status: evaluation.nextStatus,
    changed_by: auth.ctx.userId,
    note: `${reason} (${evaluation.policyTier})`,
  });

  return NextResponse.json({ booking: updated, policy_tier: evaluation.policyTier });
}
