import { NextResponse } from "next/server";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ComplaintRow } from "@/types/database";
import type { ComplaintStatus } from "@/types/domain";

const ALLOWED_STATUSES = new Set<ComplaintStatus>(["open", "under_review", "resolved", "closed"]);

/**
 * PATCH /api/admin/complaints/[complaintId]
 * Updates complaint status and resolution notes, and logs an immutable audit entry.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ complaintId: string }> }
) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { complaintId } = await params;

  let body: { status?: unknown; resolution_notes?: unknown };
  try {
    body = (await request.json()) as { status?: unknown; resolution_notes?: unknown };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid JSON request body." } },
      { status: 400 }
    );
  }

  const nextStatus = body.status as ComplaintStatus;
  if (!ALLOWED_STATUSES.has(nextStatus)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid complaint status." } },
      { status: 400 }
    );
  }

  const resolutionNotes =
    typeof body.resolution_notes === "string" && body.resolution_notes.trim().length > 0
      ? body.resolution_notes.trim()
      : null;

  if ((nextStatus === "resolved" || nextStatus === "closed") && !resolutionNotes) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Resolution notes are required when resolving or closing a complaint.",
        },
      },
      { status: 400 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const { data: existing, error: fetchError } = await adminClient
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .maybeSingle<ComplaintRow>();

  if (fetchError) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: fetchError.message } }, { status: 400 });
  }
  if (!existing) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Complaint not found." } }, { status: 404 });
  }

  const isClosing = nextStatus === "resolved" || nextStatus === "closed";
  const nowIso = new Date().toISOString();

  const { data: updated, error: updateError } = await adminClient
    .from("complaints")
    .update({
      status: nextStatus,
      resolution_notes: resolutionNotes ?? existing.resolution_notes,
      resolved_by: isClosing ? auth.ctx.userId : null,
      resolved_at: isClosing ? nowIso : null,
    })
    .eq("id", complaintId)
    .select("*")
    .single<ComplaintRow>();

  if (updateError || !updated) {
    return NextResponse.json(
      { error: { code: "DB_ERROR", message: updateError?.message ?? "Failed to update complaint." } },
      { status: 400 }
    );
  }

  await recordAdminAudit(adminClient, {
    actorId: auth.ctx.userId,
    action: `complaint.${nextStatus}`,
    entityType: "complaint",
    entityId: complaintId,
    metadata: {
      booking_id: existing.booking_id,
      previous_status: existing.status,
      next_status: nextStatus,
      resolution_notes: resolutionNotes,
    },
  });

  return NextResponse.json({ complaint: updated });
}
