import { NextResponse } from "next/server";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { VehicleRow } from "@/types/database";

/**
 * PATCH /api/admin/vehicles/[vehicleId]/moderate
 * Enables or disables administrative moderation lock (`is_moderated_disabled`) on a vehicle.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ vehicleId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { vehicleId } = await params;

  let body: { is_moderated_disabled?: unknown; reason?: unknown };
  try {
    body = (await request.json()) as { is_moderated_disabled?: unknown; reason?: unknown };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  if (typeof body.is_moderated_disabled !== "boolean") {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "is_moderated_disabled boolean is required." } },
      { status: 400 }
    );
  }

  const reason =
    typeof body.reason === "string" && body.reason.trim().length > 0 ? body.reason.trim() : null;

  if (body.is_moderated_disabled && !reason) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A moderation reason is required to disable a vehicle." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: existing, error: fetchError } = await adminClient
    .from("vehicles")
    .select("*")
    .eq("id", vehicleId)
    .maybeSingle<VehicleRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!existing) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Vehicle not found." } }, { status: 404 });
  }

  const { data: updated, error: updateError } = await adminClient
    .from("vehicles")
    .update({ is_moderated_disabled: body.is_moderated_disabled })
    .eq("id", vehicleId)
    .select("*")
    .single<VehicleRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to moderate vehicle." } },
      { status: 400 }
    );
  }

  await recordAdminAudit(adminClient, {
    actorId: auth.ctx.userId,
    action: body.is_moderated_disabled ? "vehicle.moderation_disabled" : "vehicle.moderation_restored",
    entityType: "vehicle",
    entityId: vehicleId,
    metadata: {
      unit_identifier: existing.unit_identifier,
      title: existing.title,
      previous_is_moderated_disabled: existing.is_moderated_disabled,
      is_moderated_disabled: body.is_moderated_disabled,
      reason,
    },
  });

  return NextResponse.json({ vehicle: updated });
}
