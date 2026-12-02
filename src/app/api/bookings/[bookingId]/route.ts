import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * GET /api/bookings/[bookingId]
 * Returns booking details, status timeline, and payment record for authorized participants.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  const { bookingId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: booking, error } = await supabase
    .from("bookings")
    .select(
      "*, vehicles(id, title, unit_identifier, category, make, model, year), rental_shops(id, name, address_line, city, state, phone), booking_status_history(*), payments(*)"
    )
    .eq("id", bookingId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }
  if (!booking) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Booking not found." } }, { status: 404 });
  }

  return NextResponse.json({ booking });
}
