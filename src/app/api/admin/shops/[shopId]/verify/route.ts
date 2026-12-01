import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RentalShopRow } from "@/types/database";

/**
 * POST /api/admin/shops/[shopId]/verify
 * Approves, rejects, or suspends a rental shop and writes an audit log entry.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ shopId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { shopId } = await params;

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
  if (action !== "approve" && action !== "reject" && action !== "suspend") {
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
    .from("rental_shops")
    .select("*")
    .eq("id", shopId)
    .maybeSingle<RentalShopRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!existing) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Shop not found." } }, { status: 404 });
  }

  const verificationStatus =
    action === "approve" ? "approved" : action === "reject" ? "rejected" : "suspended";

  const { data: updated, error: updateError } = await adminClient
    .from("rental_shops")
    .update({
      verification_status: verificationStatus,
      rejection_reason: action === "approve" ? null : reason,
      verified_by: auth.ctx.userId,
      verified_at: new Date().toISOString(),
    })
    .eq("id", shopId)
    .select("*")
    .single<RentalShopRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to update shop." } },
      { status: 400 }
    );
  }

  await adminClient.from("audit_logs").insert({
    actor_id: auth.ctx.userId,
    actor_role: "admin",
    action: `shop.${action}`,
    entity_type: "rental_shop",
    entity_id: shopId,
    metadata: {
      previous_status: existing.verification_status,
      new_status: verificationStatus,
      reason,
    },
  });

  return NextResponse.json({ shop: updated });
}
