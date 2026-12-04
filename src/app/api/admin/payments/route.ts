import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/payments
 * Lists all payment records with booking, customer, and provider context.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from("payments")
    .select(
      "*, bookings(id, booking_reference, status, total_amount), profiles!payments_customer_id_fkey(id, full_name, email), providers(id, business_name)"
    )
    .order("created_at", { ascending: false });

  if (status) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ payments: data ?? [] });
}
