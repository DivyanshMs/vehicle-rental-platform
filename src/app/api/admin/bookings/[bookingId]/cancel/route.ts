import { NextResponse } from "next/server";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireApiAuth } from "@/lib/auth/session";
import { isTerminalBookingStatus } from "@/lib/booking/state-machine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingRow } from "@/types/database";

/**
 * POST /api/admin/bookings/[bookingId]/cancel
 * Performs administrative cancellation (`cancelled_by_admin`) and logs both booking_status_history and audit_logs.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { bookingId } = await params;

  let reason = "";
  try {
    const body = (await request.json()) as { reason?: unknown };
    if (typeof body.reason === "string") {
      reason = body.reason.trim();
    }
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  if (!reason) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A cancellation reason is required." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: booking, error: fetchError } = await adminClient
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .maybeSingle<BookingRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!booking) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Booking not found." } }, { status: 404 });
  }
  if (isTerminalBookingStatus(booking.status)) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_TRANSITION",
          message: `Cannot cancel booking already in terminal status '${booking.status}'.`,
        },
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await adminClient
    .from("bookings")
    .update({
      status: "cancelled_by_admin",
      cancellation_reason: reason,
      cancelled_by: auth.ctx.userId,
      cancelled_at: nowIso,
      expires_at: null,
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
    to_status: "cancelled_by_admin",
    changed_by: auth.ctx.userId,
    note: `Admin cancellation: ${reason}`,
  });

  await recordAdminAudit(adminClient, {
    actorId: auth.ctx.userId,
    action: "booking.cancelled_by_admin",
    entityType: "booking",
    entityId: booking.id,
    metadata: {
      booking_reference: booking.booking_reference,
      previous_status: booking.status,
      reason,
    },
  });

  return NextResponse.json({ booking: updated });
}
