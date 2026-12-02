import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/shops/[shopId]
 * Publicly returns an approved, active shop and its active vehicles.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  const { shopId } = await params;
  const supabase = createSupabaseAdminClient();

  const { data: shop } = await supabase
    .from("rental_shops")
    .select(
      "id, name, description, phone, address_line, city, state, postal_code, country, timezone, latitude, longitude, operating_hours, delivery_enabled, delivery_radius_km, delivery_fee, providers!inner(business_name, verification_status, is_suspended)"
    )
    .eq("id", shopId)
    .eq("verification_status", "approved")
    .eq("is_active", true)
    .eq("providers.verification_status", "approved")
    .eq("providers.is_suspended", false)
    .maybeSingle();

  if (!shop) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Shop not found." } },
      { status: 404 }
    );
  }

  const { data: vehicles } = await supabase
    .from("vehicles")
    .select(
      "id, shop_id, title, category, make, model, year, transmission, fuel_type, seating_capacity, hourly_rate, daily_rate, currency, specs, vehicle_images(id, public_url, is_primary, display_order)"
    )
    .eq("shop_id", shopId)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .order("created_at", { ascending: false });

  return NextResponse.json({ shop, vehicles: vehicles ?? [] });
}
