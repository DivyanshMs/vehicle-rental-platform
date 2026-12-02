import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateVehiclePayload } from "@/lib/validation/vehicle";
import type { RentalShopRow, VehicleImageRow, VehicleRow } from "@/types/database";

/**
 * GET /api/provider/vehicles?shop_id=<uuid>
 * Lists all physical vehicles owned by the authenticated provider.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ vehicles: [] });
  }

  const { searchParams } = new URL(request.url);
  const shopId = searchParams.get("shop_id");

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("vehicles")
    .select("*, rental_shops(id, name, city, verification_status), vehicle_images(*)")
    .eq("provider_id", auth.ctx.provider.id)
    .order("created_at", { ascending: false });

  if (shopId) {
    query = query.eq("shop_id", shopId);
  }

  const { data, error } = await query.returns<
    Array<
      VehicleRow & {
        rental_shops: Pick<RentalShopRow, "id" | "name" | "city" | "verification_status"> | null;
        vehicle_images: VehicleImageRow[];
      }
    >
  >();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ vehicles: data ?? [] });
}

/**
 * POST /api/provider/vehicles
 * Adds a new physical vehicle record to an owned shop.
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

  const validated = validateVehiclePayload(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: validated.errors.join(" ") } },
      { status: 400 }
    );
  }

  const input = validated.data;
  const supabase = await createSupabaseServerClient();

  // Verify the target shop belongs to the authenticated provider
  const { data: shop } = await supabase
    .from("rental_shops")
    .select("id, provider_id")
    .eq("id", input.shop_id)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<Pick<RentalShopRow, "id" | "provider_id">>();

  if (!shop) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Target shop does not belong to your provider account." } },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("vehicles")
    .insert({
      shop_id: shop.id,
      provider_id: auth.ctx.provider!.id,
      unit_identifier: input.unit_identifier,
      title: input.title,
      category: input.category,
      make: input.make,
      model: input.model,
      year: input.year,
      transmission: input.transmission,
      fuel_type: input.fuel_type,
      seating_capacity: input.seating_capacity,
      specs: input.specs,
      hourly_rate: input.hourly_rate,
      daily_rate: input.daily_rate,
      currency: input.currency,
      is_active: input.is_active,
      is_moderated_disabled: false,
    })
    .select("*")
    .single<VehicleRow>();

  if (error) {
    const status = error.code === "23505" ? 409 : 400;
    const message =
      error.code === "23505"
        ? "A physical vehicle with this unit identifier already exists in this shop."
        : error.message;
    return NextResponse.json({ error: { code: "DB_ERROR", message } }, { status });
  }

  return NextResponse.json({ vehicle: data }, { status: 201 });
}
