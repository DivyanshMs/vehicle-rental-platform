import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * GET /api/payments
 * Returns payment transaction history scoped to the authenticated customer, provider, or admin.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const bookingId = searchParams.get("booking_id");

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("payments")
    .select("*, bookings(id, booking_reference, status, start_time, end_time)")
    .order("created_at", { ascending: false });

  if (bookingId) {
    query = query.eq("booking_id", bookingId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: error.message } },
      { status: 400 }
    );
  }

  return NextResponse.json({ payments: data ?? [] });
}
