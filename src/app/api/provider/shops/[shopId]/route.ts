import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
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

/**
 * DELETE /api/provider/shops/[shopId]
 * Deletes a rental shop (by owning provider or admin) only when 0 bookings exist,
 * cleaning up any associated vehicle-images storage objects.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  const auth = await requireApiAuth("customer");
  if (!auth.ok) return auth.response;

  const isAdmin = auth.ctx.profile.role === "admin";
  if (!isAdmin && (!auth.ctx.provider || auth.ctx.provider.verification_status !== "approved" || auth.ctx.provider.is_suspended)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Approved provider or administrator access required." } },
      { status: 403 }
    );
  }

  const { shopId } = await params;
  const db = isAdmin ? createSupabaseAdminClient() : await createSupabaseServerClient();

  const { data: existingShop } = await db
    .from("rental_shops")
    .select("id, provider_id")
    .eq("id", shopId)
    .maybeSingle<Pick<RentalShopRow, "id" | "provider_id">>();

  if (!existingShop) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Shop not found." } }, { status: 404 });
  }

  if (!isAdmin && existingShop.provider_id !== auth.ctx.provider!.id) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Shop not found." } }, { status: 404 });
  }

  const { count: bookingCount } = await db
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId);

  if ((bookingCount ?? 0) > 0) {
    return NextResponse.json(
      {
        error: {
          code: "SHOP_HAS_BOOKINGS",
          message: "Cannot delete a shop with existing or historical bookings. Deactivate it instead.",
        },
      },
      { status: 409 }
    );
  }

  // Collect all vehicle image paths under this shop before deleting vehicles and shop
  const { data: shopVehicles } = await db
    .from("vehicles")
    .select("id")
    .eq("shop_id", shopId)
    .returns<Array<{ id: string }>>();

  const vehicleIds = (shopVehicles ?? []).map((v) => v.id);
  let storagePaths: string[] = [];

  if (vehicleIds.length > 0) {
    const { data: images } = await db
      .from("vehicle_images")
      .select("storage_path")
      .in("vehicle_id", vehicleIds)
      .returns<Array<{ storage_path: string }>>();
    storagePaths = (images ?? []).map((i) => i.storage_path).filter(Boolean);

    const { error: vehDelError } = await db.from("vehicles").delete().eq("shop_id", shopId);
    if (vehDelError) {
      return NextResponse.json({ error: { code: "DB_ERROR", message: vehDelError.message } }, { status: 400 });
    }
  }

  const { error: shopDelError } = await db.from("rental_shops").delete().eq("id", shopId);
  if (shopDelError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: shopDelError.message } }, { status: 400 });
  }

  if (storagePaths.length > 0) {
    const { error: storageError } = await db.storage.from("vehicle-images").remove(storagePaths);
    if (storageError) {
      console.warn("Shop deleted, but failed to clean up vehicle images:", storageError.message);
    }
  }

  return NextResponse.json({ ok: true });
}
