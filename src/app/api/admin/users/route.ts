import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProfileRow } from "@/types/database";

/**
 * GET /api/admin/users
 * Lists platform user accounts (customers, providers, admins) for admin oversight.
 */
export async function GET(request: Request) {
  const auth = await requireApiAuth("admin");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const role = searchParams.get("role");

  const adminClient = createSupabaseAdminClient();
  let query = adminClient
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (role === "customer" || role === "provider" || role === "admin") {
    query = query.eq("role", role);
  }

  const { data, error } = await query.returns<ProfileRow[]>();
  if (error) {
    return NextResponse.json({ error: { code: "DB_ERROR", message: error.message } }, { status: 400 });
  }

  return NextResponse.json({ users: data ?? [] });
}
