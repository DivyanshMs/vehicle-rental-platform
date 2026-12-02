import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * GET /api/provider/bookings?status=...&shop_id=...
 * Lists bookings for all rental shops owned by the authenticated provider.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ bookings: [] });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const shopId = searchParams.get("shop_id");

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("bookings")
    .select(
      "*, vehicles(id, title, unit_identifier), rental_shops(id, name), profiles!bookings_customer_id_fkey(id, full_name, email, phone), payments(status, payment_method, amount)"
    )
    .eq("provider_id", auth.ctx.provider.id)
    .order("start_time", { ascending: true });

  if (status) {
    query = query.eq("status", status);
  }
  if (shopId) {
    query = query.eq("shop_id", shopId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ bookings: data ?? [] });
}
