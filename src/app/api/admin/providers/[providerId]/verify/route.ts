import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProviderRow } from "@/types/database";

/**
 * POST /api/admin/providers/[providerId]/verify
 * Approves, rejects, suspends, or reactivates a provider application and logs the audit event.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ providerId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { providerId } = await params;

  let body: { action?: unknown; rejection_reason?: unknown };
  try {
    body = (await request.json()) as { action?: unknown; rejection_reason?: unknown };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const action = body.action;
  if (
    action !== "approve" &&
    action !== "reject" &&
    action !== "suspend" &&
    action !== "reactivate"
  ) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid verification action." } },
      { status: 400 }
    );
  }

  const reason =
    typeof body.rejection_reason === "string" && body.rejection_reason.trim().length > 0
      ? body.rejection_reason.trim()
      : null;

  if ((action === "reject" || action === "suspend") && !reason) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "A reason is required to reject or suspend." } },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: existing, error: fetchError } = await adminClient
    .from("providers")
    .select("*")
    .eq("id", providerId)
    .maybeSingle<ProviderRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!existing) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Provider not found." } }, { status: 404 });
  }

  const verificationStatus =
    action === "approve" || action === "reactivate"
      ? "approved"
      : action === "reject"
        ? "rejected"
        : "suspended";

  const isSuspended = action === "suspend";
  const nowIso = new Date().toISOString();

  const { data: updated, error: updateError } = await adminClient
    .from("providers")
    .update({
      verification_status: verificationStatus,
      is_suspended: isSuspended,
      rejection_reason: action === "approve" || action === "reactivate" ? null : reason,
      verified_by: auth.ctx.userId,
      verified_at: nowIso,
    })
    .eq("id", providerId)
    .select("*")
    .single<ProviderRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to update provider." } },
      { status: 400 }
    );
  }

  // Promote customer role to 'provider' upon approval (never overwrite an existing admin)
  if (action === "approve" || action === "reactivate") {
    const { error: roleError } = await adminClient
      .from("profiles")
      .update({ role: "provider" })
      .eq("id", existing.user_id)
      .eq("role", "customer");

    if (roleError) {
      return NextResponse.json(
        { error: { code: "ROLE_PROMOTION_FAILED", message: roleError.message } },
        { status: 500 }
      );
    }
  }

  await adminClient.from("audit_logs").insert({
    actor_id: auth.ctx.userId,
    actor_role: "admin",
    action: `provider.${action}`,
    entity_type: "provider",
    entity_id: providerId,
    metadata: {
      previous_status: existing.verification_status,
      new_status: verificationStatus,
      reason,
    },
  });

  return NextResponse.json({ provider: updated });
}
