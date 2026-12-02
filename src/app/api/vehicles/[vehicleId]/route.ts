import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/vehicles/[vehicleId]
 * Publicly returns an active vehicle belonging to an approved shop & provider.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const { vehicleId } = await params;
  const supabase = createSupabaseAdminClient();

  const { data: vehicle } = await supabase
    .from("vehicles")
    .select(
      "id, shop_id, title, category, make, model, year, transmission, fuel_type, seating_capacity, hourly_rate, daily_rate, currency, specs, vehicle_images(id, public_url, is_primary, display_order), rental_shops!inner(id, name, address_line, city, state, latitude, longitude, operating_hours, delivery_enabled, delivery_radius_km, delivery_fee, verification_status, is_active, providers!inner(business_name, verification_status, is_suspended))"
    )
    .eq("id", vehicleId)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false)
    .eq("rental_shops.verification_status", "approved")
    .eq("rental_shops.is_active", true)
    .eq("rental_shops.providers.verification_status", "approved")
    .eq("rental_shops.providers.is_suspended", false)
    .maybeSingle();

  if (!vehicle) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Vehicle not found." } },
      { status: 404 }
    );
  }

  return NextResponse.json({ vehicle });
}
