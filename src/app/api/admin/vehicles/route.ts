import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/vehicles
 * Lists all marketplace vehicles with shop and provider context for moderation.
 */
export async function GET() {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("vehicles")
    .select(
      "*, rental_shops(id, name, city, providers(id, business_name))"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ vehicles: data ?? [] });
}
