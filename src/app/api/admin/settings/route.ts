import { NextResponse } from "next/server";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PlatformSettingsRow } from "@/types/database";

const SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

/**
 * GET /api/admin/settings
 * Returns current platform configuration settings.
 */
export async function GET() {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("platform_settings")
    .select("*")
    .eq("id", SETTINGS_ID)
    .maybeSingle<PlatformSettingsRow>();

  if (error || !data) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: error?.message ?? "Platform settings not found." } },
      { status: 404 }
    );
  }

  return NextResponse.json({ settings: data });
}

/**
 * PATCH /api/admin/settings
 * Validates and updates platform-wide operational settings with audit logging.
 */
export async function PATCH(request: Request) {
  const auth = await requireApiAuth("admin");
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

  const radius = Number(body.default_search_radius_km);
  const holdMinutes = Number(body.online_hold_minutes);
  const cancelHours = Number(body.free_cancellation_hours);
  const maintenanceMode = body.maintenance_mode;
  const supportEmail = typeof body.support_email === "string" ? body.support_email.trim() : "";

  if (!Number.isFinite(radius) || radius < 1 || radius > 100) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "default_search_radius_km must be between 1 and 100." } },
      { status: 400 }
    );
  }
  if (!Number.isInteger(holdMinutes) || holdMinutes < 5 || holdMinutes > 120) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "online_hold_minutes must be an integer between 5 and 120." } },
      { status: 400 }
    );
  }
  if (!Number.isInteger(cancelHours) || cancelHours < 0 || cancelHours > 168) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "free_cancellation_hours must be an integer between 0 and 168." } },
      { status: 400 }
    );
  }
  if (typeof maintenanceMode !== "boolean") {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "maintenance_mode must be a boolean." } },
      { status: 400 }
    );
  }
  if (!supportEmail || !supportEmail.includes("@")) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A valid support_email is required." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: existing } = await adminClient
    .from("platform_settings")
    .select("*")
    .eq("id", SETTINGS_ID)
    .maybeSingle<PlatformSettingsRow>();

  const { data: updated, error: updateError } = await adminClient
    .from("platform_settings")
    .update({
      default_search_radius_km: radius,
      online_hold_minutes: holdMinutes,
      free_cancellation_hours: cancelHours,
      maintenance_mode: maintenanceMode,
      support_email: supportEmail,
      updated_by: auth.ctx.userId,
    })
    .eq("id", SETTINGS_ID)
    .select("*")
    .single<PlatformSettingsRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to update settings." } },
      { status: 400 }
    );
  }

  await recordAdminAudit(adminClient, {
    actorId: auth.ctx.userId,
    action: "platform_settings.updated",
    entityType: "platform_settings",
    entityId: SETTINGS_ID,
    metadata: {
      previous: existing ?? null,
      next: {
        default_search_radius_km: radius,
        online_hold_minutes: holdMinutes,
        free_cancellation_hours: cancelHours,
        maintenance_mode: maintenanceMode,
        support_email: supportEmail,
      },
    },
  });

  return NextResponse.json({ settings: updated });
}
