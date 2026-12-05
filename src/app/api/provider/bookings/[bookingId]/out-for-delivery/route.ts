import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingRow } from "@/types/database";

function sanitizeOptionalText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

/**
 * POST /api/provider/bookings/[bookingId]/out-for-delivery
 * Marks a confirmed delivery booking as out for delivery with optional partner metadata.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { bookingId } = await params;

  let body: {
    delivery_partner_name?: unknown;
    delivery_partner_phone?: unknown;
    delivery_eta_note?: unknown;
  } = {};

  try {
    const raw = await request.text();
    if (raw.trim().length > 0) {
      body = JSON.parse(raw) as typeof body;
    }
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const deliveryPartnerName = sanitizeOptionalText(body.delivery_partner_name, 100);
  const deliveryPartnerPhone = sanitizeOptionalText(body.delivery_partner_phone, 30);
  const deliveryEtaNote = sanitizeOptionalText(body.delivery_eta_note, 200);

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

  if (booking.fulfillment_type !== "delivery") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_FULFILLMENT_TYPE",
          message: "Only delivery bookings can be marked out for delivery.",
        },
      },
      { status: 409 }
    );
  }

  if (booking.status !== "confirmed") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_TRANSITION",
          message: "Only confirmed bookings can be marked out for delivery.",
        },
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: updatedBooking, error: updateError } = await adminClient
    .from("bookings")
    .update({
      status: "out_for_delivery",
      out_for_delivery_at: nowIso,
      delivery_partner_name: deliveryPartnerName,
      delivery_partner_phone: deliveryPartnerPhone,
      delivery_eta_note: deliveryEtaNote,
    })
    .eq("id", booking.id)
    .eq("status", "confirmed")
    .eq("fulfillment_type", "delivery")
    .select("*")
    .maybeSingle<BookingRow>();

  if (updateError) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError.message } },
      { status: 400 }
    );
  }
  if (!updatedBooking) {
    return NextResponse.json(
      {
        error: {
          code: "CONCURRENT_MODIFICATION",
          message: "Booking status changed before update could complete.",
        },
      },
      { status: 409 }
    );
  }

  const historyNoteParts = ["Provider marked booking out for delivery"];
  if (deliveryPartnerName) historyNoteParts.push(`Partner: ${deliveryPartnerName}`);
  if (deliveryEtaNote) historyNoteParts.push(`ETA: ${deliveryEtaNote}`);

  await adminClient.from("booking_status_history").insert({
    booking_id: booking.id,
    from_status: "confirmed",
    to_status: "out_for_delivery",
    changed_by: auth.ctx.userId,
    note: historyNoteParts.join(" · "),
  });

  return NextResponse.json({ booking: updatedBooking });
}
