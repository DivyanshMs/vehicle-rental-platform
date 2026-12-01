import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProviderRow } from "@/types/database";

/**
 * GET /api/admin/providers?status=pending|approved|rejected|suspended
 * Lists provider applications for administrator review.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from("providers")
    .select("*")
    .order("created_at", { ascending: false });

  if (status && ["pending", "approved", "rejected", "suspended"].includes(status)) {
    query = query.eq("verification_status", status);
  }

  const { data, error } = await query.returns<ProviderRow[]>();
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ providers: data ?? [] });
}
