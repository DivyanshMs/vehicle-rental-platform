import { NextResponse } from "next/server";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProfileRow } from "@/types/database";

/**
 * PATCH /api/admin/users/[userId]
 * Suspends or reactivates a customer/provider profile and records an admin audit log.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { userId } = await params;

  let body: { is_suspended?: unknown; reason?: unknown };
  try {
    body = (await request.json()) as { is_suspended?: unknown; reason?: unknown };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  if (typeof body.is_suspended !== "boolean") {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "is_suspended boolean is required." } },
      { status: 400 }
    );
  }

  const reason =
    typeof body.reason === "string" && body.reason.trim().length > 0 ? body.reason.trim() : null;

  if (body.is_suspended && !reason) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A reason is required to suspend a user." } },
      { status: 400 }
    );
  }

  if (userId === auth.ctx.userId) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Administrators cannot suspend their own account." } },
      { status: 403 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: target, error: fetchError } = await adminClient
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!target) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "User not found." } }, { status: 404 });
  }
  if (target.role === "admin") {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Cannot modify suspension on another administrator." } },
      { status: 403 }
    );
  }

  const { data: updated, error: updateError } = await adminClient
    .from("profiles")
    .update({ is_suspended: body.is_suspended })
    .eq("id", userId)
    .select("*")
    .single<ProfileRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to update user." } },
      { status: 400 }
    );
  }

  await recordAdminAudit(adminClient, {
    actorId: auth.ctx.userId,
    action: body.is_suspended ? "user.suspended" : "user.reactivated",
    entityType: "profile",
    entityId: userId,
    metadata: {
      target_email: target.email,
      target_role: target.role,
      previous_is_suspended: target.is_suspended,
      is_suspended: body.is_suspended,
      reason,
    },
  });

  return NextResponse.json({ user: updated });
}
