import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { VehicleBlockRow, VehicleRow } from "@/types/database";

/**
 * GET /api/provider/vehicles/[vehicleId]/blocks
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("provider_portal");
  if (!auth.ok) return auth.response;
  if (!auth.ctx.provider) {
    return NextResponse.json({ blocks: [] });
  }

  const { vehicleId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("vehicle_blocks")
    .select("*")
    .eq("vehicle_id", vehicleId)
    .eq("provider_id", auth.ctx.provider.id)
    .order("start_time", { ascending: true })
    .returns<VehicleBlockRow[]>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ blocks: data ?? [] });
}

/**
 * POST /api/provider/vehicles/[vehicleId]/blocks
 * Creates a maintenance or offline unavailability window for a physical vehicle.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("approved_provider");
  if (!auth.ok) return auth.response;

  const { vehicleId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("id, provider_id")
    .eq("id", vehicleId)
    .eq("provider_id", auth.ctx.provider!.id)
    .maybeSingle<Pick<VehicleRow, "id" | "provider_id">>();

  if (!vehicle) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  let body: { start_time?: unknown; end_time?: unknown; reason?: unknown };
  try {
    body = (await request.json()) as { start_time?: unknown; end_time?: unknown; reason?: unknown };
  } catch {
    return NextResponse.json({ error: { code: "INVALID_JSON", message: "Invalid JSON body." } }, { status: 400 });
  }

  const startMs = typeof body.start_time === "string" ? Date.parse(body.start_time) : NaN;
  const endMs = typeof body.end_time === "string" ? Date.parse(body.end_time) : NaN;

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Valid start_time and end_time (end > start) are required." } },
      { status: 400 }
    );
  }

  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : null;

  // Reject maintenance blocks overlapping existing blocking bookings
  const { count: conflictingBookings, error: conflictCheckError } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("vehicle_id", vehicle.id)
    .in("status", ["pending", "confirmed", "out_for_delivery", "active"])
    .lt("start_time", endIso)
    .gt("end_time", startIso);

  if (conflictCheckError) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: conflictCheckError.message } },
      { status: 400 }
    );
  }

  if ((conflictingBookings ?? 0) > 0) {
    return NextResponse.json(
      {
        error: {
          code: "BOOKING_CONFLICT",
          message:
            "Cannot block this maintenance window because an existing pending, confirmed, or active booking overlaps it.",
        },
      },
      { status: 409 }
    );
  }

  const { data, error } = await supabase
    .from("vehicle_blocks")
    .insert({
      vehicle_id: vehicle.id,
      provider_id: vehicle.provider_id,
      start_time: startIso,
      end_time: endIso,
      reason,
      created_by: auth.ctx.userId,
    })
    .select("*")
    .single<VehicleBlockRow>();

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ block: data }, { status: 201 });
}
