import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateShopPayload } from "@/lib/validation/shop";
import type { RentalShopRow } from "@/types/database";

/**
 * GET /api/provider/shops/[shopId]
 * Fetches a single shop owned by the authenticated provider.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Shop not found." } }, { status: 404 });
  }

  const { shopId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("rental_shops")
    .select("*")
    .eq("id", shopId)
    .eq("provider_id", auth.ctx.provider.id)
    .maybeSingle<RentalShopRow>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }
  if (!data) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Shop not found." } }, { status: 404 });
  }

  return NextResponse.json({ shop: data });
}

/**
 * PATCH /api/provider/shops/[shopId]
 * Updates an owned shop's profile, coordinates, operating hours, and delivery settings.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { shopId } = await params;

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

  const updatePayload: Record<string, unknown> = {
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
    operating_hours: shop.operating_hours,
    delivery_enabled: shop.delivery_enabled,
    delivery_radius_km: shop.delivery_radius_km,
    delivery_fee: shop.delivery_fee,
  };

  if (typeof shop.is_active === "boolean") {
    updatePayload.is_active = shop.is_active;
  }

  const { data, error } = await supabase
    .from("rental_shops")
    .update(updatePayload)
    .eq("id", shopId)
    .eq("provider_id", auth.ctx.provider!.id)
    .select("*")
    .maybeSingle<RentalShopRow>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }
  if (!data) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Shop not found." } }, { status: 404 });
  }

  return NextResponse.json({ shop: data });
}
