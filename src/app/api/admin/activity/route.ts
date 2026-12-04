import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/activity
 * Lists immutable administrative activity logs with actor profile details.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const entityType = searchParams.get("entity_type");

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from("audit_logs")
    .select("*, profiles!audit_logs_actor_id_fkey(id, full_name, email)")
    .order("created_at", { ascending: false })
    .limit(100);

  if (entityType) {
    query = query.eq("entity_type", entityType);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ logs: data ?? [] });
}
