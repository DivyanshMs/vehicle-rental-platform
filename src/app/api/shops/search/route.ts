import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateSearchQuery } from "@/lib/validation/search";
import type { VehicleImageRow, VehicleRow } from "@/types/database";

interface NearbyShopRpcRow {
  shop_id: string;
  shop_name: string;
  city: string;
  latitude: number;
  longitude: number;
  delivery_enabled: boolean;
  delivery_fee: number;
  distance_meters: number;
  available_vehicle_count: number;
}

/**
 * GET /api/shops/search
 * Performs PostGIS radius filtering and distance sorting via `search_nearby_shops` RPC,
 * then enriches each nearby approved shop with its matching available active vehicles.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const validated = validateSearchQuery(searchParams);

  if (!validated.ok) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: validated.message } },
      { status: 400 }
    );
  }

  const q = validated.data;
  const supabase = createSupabaseAdminClient();

  const { data: nearbyShops, error: rpcError } = await supabase.rpc("search_nearby_shops", {
    p_lat: q.lat,
    p_lng: q.lng,
    p_radius_km: q.radius_km,
    p_start_time: q.start_time,
    p_end_time: q.end_time,
    p_delivery_only: q.delivery_only,
    p_category: q.category,
    p_limit: q.limit,
    p_offset: q.offset,
  });

  if (rpcError) {
    return NextResponse.json(
      { error: { code: "SEARCH_ERROR", message: rpcError.message } },
      { status: 400 }
    );
  }

  const shopRows = (nearbyShops ?? []) as NearbyShopRpcRow[];
  if (shopRows.length === 0) {
    return NextResponse.json({
      radius_km: q.radius_km,
      shops: [],
    });
  }

  const shopIds = shopRows.map((s) => s.shop_id);

  let vehicleQuery = supabase
    .from("vehicles")
    .select("id, shop_id, title, category, make, model, year, transmission, fuel_type, seating_capacity, hourly_rate, daily_rate, currency, specs, vehicle_images(id, public_url, is_primary, display_order)")
    .in("shop_id", shopIds)
    .eq("is_active", true)
    .eq("is_moderated_disabled", false);

  if (q.category) {
    vehicleQuery = vehicleQuery.eq("category", q.category);
  }
  if (q.min_price !== null) {
    vehicleQuery = vehicleQuery.gte("daily_rate", q.min_price);
  }
  if (q.max_price !== null) {
    vehicleQuery = vehicleQuery.lte("daily_rate", q.max_price);
  }

  const { data: vehiclesData, error: vehicleError } = await vehicleQuery.returns<
    Array<
      Pick<
        VehicleRow,
        | "id"
        | "shop_id"
        | "title"
        | "category"
        | "make"
        | "model"
        | "year"
        | "transmission"
        | "fuel_type"
        | "seating_capacity"
        | "hourly_rate"
        | "daily_rate"
        | "currency"
        | "specs"
      > & { vehicle_images: Array<Pick<VehicleImageRow, "id" | "public_url" | "is_primary" | "display_order">> }
    >
  >();

  if (vehicleError) {
    return NextResponse.json(
      { error: { code: "SEARCH_ERROR", message: vehicleError.message } },
      { status: 400 }
    );
  }

  let candidateVehicles = vehiclesData ?? [];

  // Exclude vehicles with overlapping blocking bookings or maintenance blocks.
  // When dates are omitted, check against NOW() so currently rented/blocked vehicles are excluded.
  if (candidateVehicles.length > 0) {
    const candidateIds = candidateVehicles.map((v) => v.id);
    const nowMs = Date.now();
    const checkStart = q.start_time ?? new Date(nowMs).toISOString();
    const checkEnd = q.end_time ?? new Date(nowMs + 1000).toISOString();

    const [{ data: conflictingBookings }, { data: conflictingBlocks }] = await Promise.all([
      supabase
        .from("bookings")
        .select("vehicle_id")
        .in("vehicle_id", candidateIds)
        .in("status", ["pending", "confirmed", "out_for_delivery", "active"])
        .lt("start_time", checkEnd)
        .gt("end_time", checkStart),
      supabase
        .from("vehicle_blocks")
        .select("vehicle_id")
        .in("vehicle_id", candidateIds)
        .lt("start_time", checkEnd)
        .gt("end_time", checkStart),
    ]);

    const unavailableIds = new Set<string>([
      ...(conflictingBookings ?? []).map((b: { vehicle_id: string }) => b.vehicle_id),
      ...(conflictingBlocks ?? []).map((b: { vehicle_id: string }) => b.vehicle_id),
    ]);

    candidateVehicles = candidateVehicles.filter((v) => !unavailableIds.has(v.id));
  }

  const vehiclesByShop = new Map<string, typeof candidateVehicles>();
  for (const v of candidateVehicles) {
    const list = vehiclesByShop.get(v.shop_id) ?? [];
    list.push(v);
    vehiclesByShop.set(v.shop_id, list);
  }

  const shops = shopRows
    .map((s) => {
      const vehicles = vehiclesByShop.get(s.shop_id) ?? [];
      return {
        shop_id: s.shop_id,
        shop_name: s.shop_name,
        city: s.city,
        latitude: s.latitude,
        longitude: s.longitude,
        delivery_enabled: s.delivery_enabled,
        delivery_fee: Number(s.delivery_fee),
        distance_km: Number((Number(s.distance_meters) / 1000).toFixed(2)),
        available_vehicle_count: vehicles.length,
        vehicles,
      };
    })
    .filter((s) => s.vehicles.length > 0);

  return NextResponse.json({
    radius_km: q.radius_km,
    shops,
  });
}
