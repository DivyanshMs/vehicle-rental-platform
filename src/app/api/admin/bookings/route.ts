import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/bookings
 * Lists all marketplace bookings for administrative oversight.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from("bookings")
    .select(
      "*, vehicles(id, title, unit_identifier), rental_shops(id, name, city), profiles!bookings_customer_id_fkey(id, full_name, email), payments(id, status, payment_method, amount, refunded_amount)"
    )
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
