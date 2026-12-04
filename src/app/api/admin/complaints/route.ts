import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/complaints
 * Lists all marketplace complaints for administrative triage and resolution.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from("complaints")
    .select(
      "*, bookings(id, booking_reference), filer:profiles!complaints_filed_by_fkey(id, full_name, email), against_provider:providers!complaints_against_provider_id_fkey(id, business_name)"
    )
    .order("created_at", { ascending: false });

  if (status) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ complaints: data ?? [] });
}
