import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateShopPayload } from "@/lib/validation/shop";
import type { RentalShopRow } from "@/types/database";

/**
 * GET /api/provider/shops
 * Lists all rental shops owned by the authenticated provider.
 */
export async function GET() {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ shops: [] });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("rental_shops")
    .select("*")
    .eq("provider_id", auth.ctx.provider.id)
    .order("created_at", { ascending: false })
    .returns<RentalShopRow[]>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ shops: data ?? [] });
}

/**
 * POST /api/provider/shops
 * Creates a new rental shop in `pending` verification status for an approved provider.
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const validated = validateShopPayload(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: validated.errors.join(" ") } },
      { status: 400 }
    );
  }

  const shop = validated.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("rental_shops")
    .insert({
      provider_id: auth.ctx.provider!.id,
      name: shop.name,
      description: shop.description,
      phone: shop.phone,
      address_line: shop.address_line,
      city: shop.city,
      state: shop.state,
      postal_code: shop.postal_code,
      country: shop.country,
      timezone: shop.timezone,
      latitude: shop.latitude,
      longitude: shop.longitude,
      location: `SRID=4326;POINT(${shop.longitude} ${shop.latitude})`,
      operating_hours: shop.operating_hours,
      delivery_enabled: shop.delivery_enabled,
      delivery_radius_km: shop.delivery_radius_km,
      delivery_fee: shop.delivery_fee,
      verification_status: "pending",
      is_active: true,
    })
    .select("*")
    .single<RentalShopRow>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ shop: data }, { status: 201 });
}
