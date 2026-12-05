import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateVehiclePayload } from "@/lib/validation/vehicle";
import type { RentalShopRow, VehicleRow } from "@/types/database";

/**
 * GET /api/provider/vehicles/[vehicleId]
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  const { vehicleId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("vehicles")
    .select("*, vehicle_images(*), vehicle_blocks(*)")
    .eq("id", vehicleId)
    .eq("provider_id", auth.ctx.provider.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }
  if (!data) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  return NextResponse.json({ vehicle: data });
}

/**
 * PATCH /api/provider/vehicles/[vehicleId]
 * Updates an owned physical vehicle.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId } = await params;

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

  // Ensure target shop belongs to this provider
  const { data: shop } = await supabase
    .from("rental_shops")
    .select("id")
    .eq("id", input.shop_id)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<Pick<RentalShopRow, "id">>();

  if (!shop) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Target shop does not belong to your provider account." } },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("vehicles")
    .update({
      shop_id: shop.id,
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
    })
    .eq("id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .select("*")
    .maybeSingle<VehicleRow>();

  if (error) {
    const status = error.code === "23505" ? 409 : 400;
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status });
  }
  if (!data) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  return NextResponse.json({ vehicle: data });
}

/**
 * DELETE /api/provider/vehicles/[vehicleId]
 * Deletes an owned vehicle only if it has no active or historical bookings.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("vehicles")
    .select("id")
    .eq("id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<{ id: string }>();

  if (!existing) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  const { count: activeBookingsCount } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("vehicle_id", vehicleId)
    .in("status", ["pending", "confirmed", "out_for_delivery", "active"]);

  if ((activeBookingsCount ?? 0) > 0) {
    return NextResponse.json(
      {
        error: {
          code: "VEHICLE_HAS_ACTIVE_BOOKINGS",
          message: "Cannot delete a vehicle with pending, confirmed, or active bookings.",
        },
      },
      { status: 409 }
    );
  }

  const { count: anyBookingsCount } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("vehicle_id", vehicleId);

  if ((anyBookingsCount ?? 0) > 0) {
    return NextResponse.json(
      {
        error: {
          code: "VEHICLE_HAS_HISTORICAL_BOOKINGS",
          message: "Vehicles with historical bookings cannot be deleted. Deactivate the vehicle instead.",
        },
      },
      { status: 409 }
    );
  }

  // Collect image storage paths before cascading DB delete
  const { data: images } = await supabase
    .from("vehicle_images")
    .select("storage_path")
    .eq("vehicle_id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .returns<Array<{ storage_path: string }>>();

  const storagePaths = (images ?? []).map((img) => img.storage_path).filter(Boolean);

  const { error } = await supabase
    .from("vehicles")
    .delete()
    .eq("id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id);

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  if (storagePaths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from("vehicle-images")
      .remove(storagePaths);
    if (storageError) {
      console.warn("Vehicle deleted, but failed to clean up storage objects:", storageError.message);
    }
  }

  return NextResponse.json({ ok: true });
}
